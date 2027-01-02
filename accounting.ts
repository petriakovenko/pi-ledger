// Pure double-entry multi-currency accounting engine, exact BigInt arithmetic,
// formatting, reporting, and atomic mutations for `petriakovenko.ledger`.

import { uuidv7 } from "@earendil-works/pi-roam/v1";
import type {
	AccountRecord,
	AccountType,
	BalanceSnapshotRecord,
	CategoryColor,
	CategoryKind,
	CategoryRecord,
	CurrencyConversion,
	CurrencyKind,
	CurrencyRecord,
	FxRateRecord,
	LedgerData,
	TransactionRecord,
} from "./contract.ts";

export const CATEGORY_COLORS: readonly CategoryColor[] = [
	"blue",
	"teal",
	"lime",
	"yellow",
	"orange",
	"pink",
	"violet",
	"green",
	"gray",
] as const;

export const CATEGORY_ICONS: readonly string[] = [
	"cart",
	"fork.knife",
	"cup.and.saucer",
	"house",
	"bolt",
	"car",
	"bag",
	"cross.case",
	"film",
	"repeat",
	"airplane",
	"building.columns",
	"tag",
	"briefcase",
	"laptopcomputer",
	"percent",
	"banknote",
] as const;

export const DEFAULT_CURRENCIES: readonly CurrencyRecord[] = [
	{ code: "USD", name: "US Dollar", symbol: "$", exponent: 2, kind: "fiat" },
	{ code: "EUR", name: "Euro", symbol: "€", exponent: 2, kind: "fiat" },
	{ code: "GBP", name: "British Pound", symbol: "£", exponent: 2, kind: "fiat" },
	{ code: "RSD", name: "Serbian Dinar", symbol: "RSD", exponent: 2, kind: "fiat" },
	{ code: "USDT", name: "Tether USD", symbol: "USDT", exponent: 2, kind: "crypto" },
	{ code: "BTC", name: "Bitcoin", symbol: "₿", exponent: 8, kind: "crypto" },
	{ code: "ETH", name: "Ethereum", symbol: "ETH", exponent: 8, kind: "crypto" },
];

export const DEFAULT_SEED_FX_USD: readonly Omit<FxRateRecord, "id">[] = [
	{ quoteCurrency: "EUR", rateNum: "108", rateDen: "100", asOf: "1970-01-01", source: "seed" },
	{ quoteCurrency: "GBP", rateNum: "127", rateDen: "100", asOf: "1970-01-01", source: "seed" },
	{ quoteCurrency: "RSD", rateNum: "1", rateDen: "109", asOf: "1970-01-01", source: "seed" },
	{ quoteCurrency: "USDT", rateNum: "1", rateDen: "1", asOf: "1970-01-01", source: "seed" },
	{ quoteCurrency: "BTC", rateNum: "90000", rateDen: "1", asOf: "1970-01-01", source: "seed" },
	{ quoteCurrency: "ETH", rateNum: "3000", rateDen: "1", asOf: "1970-01-01", source: "seed" },
];

export const DEFAULT_CATEGORIES: readonly CategoryRecord[] = [
	{
		id: "cat-groceries",
		name: "Groceries",
		kind: "expense",
		groupName: "Food",
		icon: "cart",
		color: "lime",
		archived: false,
	},
	{
		id: "cat-dining",
		name: "Dining",
		kind: "expense",
		groupName: "Food",
		icon: "fork.knife",
		color: "orange",
		archived: false,
	},
	{
		id: "cat-coffee",
		name: "Coffee",
		kind: "expense",
		groupName: "Food",
		icon: "cup.and.saucer",
		color: "orange",
		archived: false,
	},
	{
		id: "cat-housing",
		name: "Housing",
		kind: "expense",
		groupName: "Living",
		icon: "house",
		color: "blue",
		archived: false,
	},
	{
		id: "cat-utilities",
		name: "Utilities",
		kind: "expense",
		groupName: "Living",
		icon: "bolt",
		color: "yellow",
		archived: false,
	},
	{
		id: "cat-taxes",
		name: "Taxes",
		kind: "expense",
		groupName: "Living",
		icon: "building.columns",
		color: "blue",
		archived: false,
	},
	{
		id: "cat-health",
		name: "Health",
		kind: "expense",
		groupName: "Living",
		icon: "cross.case",
		color: "pink",
		archived: false,
	},
	{
		id: "cat-subscriptions",
		name: "Subscriptions",
		kind: "expense",
		groupName: "Living",
		icon: "repeat",
		color: "violet",
		archived: false,
	},
	{
		id: "cat-transport",
		name: "Transport",
		kind: "expense",
		groupName: "Transport",
		icon: "car",
		color: "teal",
		archived: false,
	},
	{
		id: "cat-shopping",
		name: "Shopping",
		kind: "expense",
		groupName: "Lifestyle",
		icon: "bag",
		color: "pink",
		archived: false,
	},
	{
		id: "cat-entertainment",
		name: "Entertainment",
		kind: "expense",
		groupName: "Lifestyle",
		icon: "film",
		color: "violet",
		archived: false,
	},
	{
		id: "cat-travel",
		name: "Travel",
		kind: "expense",
		groupName: "Lifestyle",
		icon: "airplane",
		color: "teal",
		archived: false,
	},
	{
		id: "cat-uncategorized",
		name: "Uncategorized",
		kind: "expense",
		groupName: "Other",
		icon: "tag",
		color: "gray",
		archived: false,
	},
	{
		id: "cat-salary",
		name: "Salary",
		kind: "income",
		groupName: "Work",
		icon: "briefcase",
		color: "green",
		archived: false,
	},
	{
		id: "cat-freelance",
		name: "Freelance",
		kind: "income",
		groupName: "Work",
		icon: "laptopcomputer",
		color: "green",
		archived: false,
	},
	{
		id: "cat-interest",
		name: "Interest",
		kind: "income",
		groupName: "Finance",
		icon: "percent",
		color: "green",
		archived: false,
	},
	{
		id: "cat-other-income",
		name: "Other Income",
		kind: "income",
		groupName: "Other",
		icon: "banknote",
		color: "green",
		archived: false,
	},
];

export function createDefaultLedgerData(baseCurrency = "USD"): LedgerData {
	const base = baseCurrency.trim().toUpperCase() || "USD";
	const currencies: CurrencyRecord[] = DEFAULT_CURRENCIES.map((c) => ({ ...c }));
	if (!currencies.some((c) => c.code === base)) {
		currencies.push({ code: base, name: base, symbol: base, exponent: 2, kind: "fiat" });
	}
	const fxRates: FxRateRecord[] =
		base === "USD" ? DEFAULT_SEED_FX_USD.map((r) => ({ id: `fx-seed-${r.quoteCurrency.toLowerCase()}`, ...r })) : [];
	return {
		baseCurrency: base,
		nextSeq: 1,
		currencies,
		fxRates,
		accounts: [],
		categories: DEFAULT_CATEGORIES.map((c) => ({ ...c })),
		transactions: [],
		snapshots: [],
	};
}

// ---- Dates ----

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function todayIso(now = new Date()): string {
	const y = now.getFullYear();
	const m = String(now.getMonth() + 1).padStart(2, "0");
	const d = String(now.getDate()).padStart(2, "0");
	return `${y}-${m}-${d}`;
}

export function assertIsoDate(value: string, label = "date"): string {
	const trimmed = value.trim();
	if (!ISO_DATE_RE.test(trimmed)) {
		throw new Error(`Invalid ${label} "${value}": expected YYYY-MM-DD.`);
	}
	const [y, m, d] = trimmed.split("-").map(Number);
	const dt = new Date(Date.UTC(y, m - 1, d));
	if (dt.getUTCFullYear() !== y || dt.getUTCMonth() + 1 !== m || dt.getUTCDate() !== d) {
		throw new Error(`Invalid calendar ${label} "${value}".`);
	}
	return trimmed;
}

export function addDaysIso(iso: string, days: number): string {
	const [y, m, d] = iso.split("-").map(Number);
	const dt = new Date(Date.UTC(y, m - 1, d + days));
	return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}-${String(dt.getUTCDate()).padStart(2, "0")}`;
}

export function monthBounds(iso: string): { from: string; to: string; month: string } {
	const [y, m] = iso.split("-").map(Number);
	const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
	const mm = String(m).padStart(2, "0");
	return {
		from: `${y}-${mm}-01`,
		to: `${y}-${mm}-${String(lastDay).padStart(2, "0")}`,
		month: `${y}-${mm}`,
	};
}

export function formatShortDate(iso: string): string {
	const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
	const parts = iso.split("-");
	if (parts.length !== 3) return iso;
	const mIdx = Number(parts[1]) - 1;
	const day = Number(parts[2]);
	if (mIdx < 0 || mIdx > 11 || Number.isNaN(day)) return iso;
	return `${months[mIdx]} ${day}`;
}

// ---- Exact BigInt math & parsing ----

export function pow10(exp: number): bigint {
	let r = 1n;
	for (let i = 0; i < exp; i++) r *= 10n;
	return r;
}

export function absBigInt(n: bigint): bigint {
	return n < 0n ? -n : n;
}

export function gcdBigInt(a: bigint, b: bigint): bigint {
	let x = absBigInt(a);
	let y = absBigInt(b);
	while (y !== 0n) {
		const t = x % y;
		x = y;
		y = t;
	}
	return x === 0n ? 1n : x;
}

/** Divides `num / den` (den > 0) with half-away-from-zero rounding. */
export function divRoundHalfAway(num: bigint, den: bigint): bigint {
	if (den <= 0n) throw new Error("Division by non-positive denominator.");
	if (num === 0n) return 0n;
	const neg = num < 0n;
	const absNum = neg ? -num : num;
	const q = absNum / den;
	const r = absNum % den;
	const rounded = r * 2n >= den ? q + 1n : q;
	return neg ? -rounded : rounded;
}

/**
 * Parses a human decimal amount ("1234.50", "1,234.50", "1 234,50", "42,50") into exact minor units.
 * Rejects extra decimal places beyond `exponent` and ambiguous comma grouping for currencies with exponent >= 3.
 */
export function parseDecimalToMinor(
	raw: string,
	exponent: number,
	opts?: { allowNegative?: boolean; allowZero?: boolean },
): bigint {
	let s = raw.trim().replace(/[\s\u00a0_]/g, "");
	if (s.length === 0) throw new Error("Amount is required.");
	let neg = false;
	if (s.startsWith("-")) {
		neg = true;
		s = s.slice(1);
	} else if (s.startsWith("+")) {
		s = s.slice(1);
	}
	if (neg && !opts?.allowNegative) {
		throw new Error("Amount must be positive.");
	}
	if (s.length === 0) throw new Error(`Invalid amount "${raw}".`);

	const hasComma = s.includes(",");
	const hasDot = s.includes(".");

	if (hasComma && hasDot) {
		const lastComma = s.lastIndexOf(",");
		const lastDot = s.lastIndexOf(".");
		if (lastComma > lastDot) {
			// European: 1.234,50
			s = s.replace(/\./g, "").replace(",", ".");
		} else {
			// US: 1,234.50
			s = s.replace(/,/g, "");
		}
	} else if (hasComma) {
		const parts = s.split(",");
		if (parts.length === 2 && parts[1].length === 3 && parts[0].length >= 1 && parts[0].length <= 3) {
			if (exponent >= 3) {
				throw new Error(`Ambiguous amount "${raw}" for ${exponent}-decimal currency: use plain decimal digits.`);
			}
			// Thousands separator (e.g. 1,234)
			s = parts.join("");
		} else if (parts.length === 2) {
			// Decimal comma (e.g. 42,50)
			s = `${parts[0]}.${parts[1]}`;
		} else if (parts.every((p, idx) => (idx === 0 ? p.length >= 1 && p.length <= 3 : p.length === 3))) {
			// Multiple thousands separators (1,234,567)
			s = parts.join("");
		} else {
			throw new Error(`Invalid amount "${raw}".`);
		}
	} else if (hasDot) {
		const parts = s.split(".");
		if (parts.length > 2) {
			if (parts.every((p, idx) => (idx === 0 ? p.length >= 1 && p.length <= 3 : p.length === 3))) {
				s = parts.join("");
			} else {
				throw new Error(`Invalid amount "${raw}".`);
			}
		}
	}

	if (!/^\d+(\.\d+)?$/.test(s)) {
		throw new Error(`Invalid amount "${raw}".`);
	}
	const [intPart, fracPart = ""] = s.split(".");
	if (fracPart.length > exponent) {
		throw new Error(`Amount "${raw}" has too many decimal places (max ${exponent}).`);
	}
	const paddedFrac = fracPart.padEnd(exponent, "0");
	const minor = BigInt(intPart) * pow10(exponent) + (paddedFrac.length > 0 ? BigInt(paddedFrac) : 0n);
	if (minor === 0n && !opts?.allowZero) {
		throw new Error("Amount must be greater than zero.");
	}
	return neg ? -minor : minor;
}

/** Parses an exchange rate string ("1.08", "1/109", "10/1085") into a reduced positive fraction. */
export function parseRateToFraction(raw: string): { num: bigint; den: bigint } {
	const cleaned = raw.trim().replace(/[\s\u00a0_]/g, "");
	if (cleaned.length === 0) throw new Error("Exchange rate is required.");

	const parsePositiveDecimalFraction = (part: string): { num: bigint; den: bigint } => {
		const normalized = part.includes(",") && !part.includes(".") ? part.replace(",", ".") : part;
		if (!/^\d+(\.\d+)?$/.test(normalized)) {
			throw new Error(`Invalid rate "${raw}". Use a number like 1.08 or a fraction like 1/109.`);
		}
		const [iPart, fPart = ""] = normalized.split(".");
		const den = pow10(fPart.length);
		const num = BigInt(iPart) * den + (fPart.length > 0 ? BigInt(fPart) : 0n);
		if (num <= 0n) throw new Error("Exchange rate must be greater than zero.");
		const g = gcdBigInt(num, den);
		return { num: num / g, den: den / g };
	};

	if (cleaned.includes("/")) {
		const parts = cleaned.split("/");
		if (parts.length !== 2) throw new Error(`Invalid fraction "${raw}".`);
		const left = parsePositiveDecimalFraction(parts[0]);
		const right = parsePositiveDecimalFraction(parts[1]);
		const num = left.num * right.den;
		const den = left.den * right.num;
		const g = gcdBigInt(num, den);
		return { num: num / g, den: den / g };
	}

	return parsePositiveDecimalFraction(cleaned);
}

// ---- Formatting ----

const PREFIX_SYMBOLS = new Set(["$", "€", "£", "¥", "₿", "₺", "₹", "₽", "₩", "₴", "₪"]);

function addThousandsCommas(digits: string): string {
	return digits.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

export function formatMinorNumber(minor: bigint, exponent: number): string {
	const abs = absBigInt(minor);
	const scale = pow10(exponent);
	const whole = abs / scale;
	const frac = abs % scale;
	const wholeStr = addThousandsCommas(whole.toString());
	if (exponent === 0) return wholeStr;
	const fracStr = frac.toString().padStart(exponent, "0");
	return `${wholeStr}.${fracStr}`;
}

export function formatMinor(
	minor: bigint,
	exponent: number,
	symbol: string,
	code: string,
	opts?: { showPlus?: boolean; showSign?: boolean; compact?: boolean },
): string {
	const showSign = opts?.showSign ?? true;
	const isNeg = minor < 0n;
	const sign = showSign ? (isNeg ? "-" : opts?.showPlus && minor > 0n ? "+" : "") : "";
	const sym = symbol || code;
	const isPrefix = PREFIX_SYMBOLS.has(sym);

	if (opts?.compact) {
		const val = Number(absBigInt(minor)) / 10 ** exponent;
		let compactNum: string;
		if (val >= 1_000_000_000) compactNum = `${(val / 1_000_000_000).toFixed(1)}B`;
		else if (val >= 1_000_000) compactNum = `${(val / 1_000_000).toFixed(1)}M`;
		else if (val >= 1_000) compactNum = `${(val / 1_000).toFixed(1)}k`;
		else compactNum = val.toFixed(0);
		return isPrefix ? `${sign}${sym}${compactNum}` : `${sign}${compactNum} ${sym}`;
	}

	const numStr = formatMinorNumber(minor, exponent);
	return isPrefix ? `${sign}${sym}${numStr}` : `${sign}${numStr} ${sym}`;
}

export function formatPlainDecimal(minor: bigint, exponent: number): string {
	const neg = minor < 0n;
	const abs = absBigInt(minor);
	const scale = pow10(exponent);
	const whole = abs / scale;
	const frac = abs % scale;
	const prefix = neg ? "-" : "";
	if (exponent === 0) return `${prefix}${whole.toString()}`;
	return `${prefix}${whole.toString()}.${frac.toString().padStart(exponent, "0")}`;
}

/** Formats an FX rate in human-natural orientation (`1 EUR = 1.0678 USD`, or `1 USD = 110.23 RSD` when < 1). */
export function formatFxPair(quote: string, base: string, num: bigint, den: bigint): string {
	if (num <= 0n || den <= 0n) return "—";
	const ratio = Number(num) / Number(den);
	if (ratio >= 1) {
		const decimals = ratio >= 1000 ? 2 : ratio >= 10 ? 2 : 4;
		const formatted = trimTrailingZeros(ratio.toFixed(decimals), 2);
		return `1 ${quote} = ${addThousandsCommasWithFrac(formatted)} ${base}`;
	}
	const inv = Number(den) / Number(num);
	const decimals = inv >= 1000 ? 2 : inv >= 10 ? 2 : 4;
	const formatted = trimTrailingZeros(inv.toFixed(decimals), 2);
	return `1 ${base} = ${addThousandsCommasWithFrac(formatted)} ${quote}`;
}

function trimTrailingZeros(s: string, minDecimals: number): string {
	if (!s.includes(".")) return s;
	const [i, f] = s.split(".");
	let end = f.length;
	while (end > minDecimals && f[end - 1] === "0") end--;
	return end === 0 ? i : `${i}.${f.slice(0, end)}`;
}

function addThousandsCommasWithFrac(s: string): string {
	const [i, f] = s.split(".");
	const wi = addThousandsCommas(i);
	return f !== undefined ? `${wi}.${f}` : wi;
}

// ---- Lookup helpers ----

export function getCurrency(data: LedgerData, code: string): CurrencyRecord {
	const upper = code.trim().toUpperCase();
	const found = data.currencies.find((c) => c.code === upper);
	if (!found) throw new Error(`Unknown currency "${code}".`);
	return found;
}

export function getBaseCurrency(data: LedgerData): CurrencyRecord {
	return (
		data.currencies.find((c) => c.code === data.baseCurrency) ?? {
			code: data.baseCurrency,
			name: data.baseCurrency,
			symbol: data.baseCurrency === "USD" ? "$" : data.baseCurrency,
			exponent: 2,
			kind: "fiat",
		}
	);
}

/**
 * Finds the effective FX rate (`1 currency = num/den baseCurrency`) on `asOf`.
 * Rule: newest rate with `rate.asOf <= asOf`; if none, earliest known rate.
 */
export function getEffectiveFxRate(
	data: LedgerData,
	currency: string,
	asOf: string,
): { num: bigint; den: bigint; record?: FxRateRecord } {
	const code = currency.trim().toUpperCase();
	if (code === data.baseCurrency) return { num: 1n, den: 1n };
	const matching = data.fxRates.filter((r) => r.quoteCurrency === code);
	if (matching.length === 0) {
		throw new Error(`No exchange rate set for ${code} -> ${data.baseCurrency}. Set one in Currencies first.`);
	}
	const onOrBefore = matching.filter((r) => r.asOf <= asOf);
	const chosen =
		onOrBefore.length > 0
			? onOrBefore.reduce((best, cur) => (cur.asOf >= best.asOf ? cur : best))
			: matching.reduce((best, cur) => (cur.asOf <= best.asOf ? cur : best));
	return {
		num: BigInt(chosen.rateNum),
		den: BigInt(chosen.rateDen),
		record: chosen,
	};
}

export function getLatestFxRate(data: LedgerData, currency: string): FxRateRecord | undefined {
	const code = currency.trim().toUpperCase();
	const matching = data.fxRates.filter((r) => r.quoteCurrency === code);
	if (matching.length === 0) return undefined;
	return matching.reduce((best, cur) => (cur.asOf >= best.asOf ? cur : best));
}

export function convertToBaseMinor(
	amountMinor: bigint,
	fromExp: number,
	baseExp: number,
	rateNum: bigint,
	rateDen: bigint,
): bigint {
	let num = amountMinor * rateNum;
	let den = rateDen;
	if (baseExp > fromExp) {
		num *= pow10(baseExp - fromExp);
	} else if (fromExp > baseExp) {
		den *= pow10(fromExp - baseExp);
	}
	return divRoundHalfAway(num, den);
}

/**
 * The effective rate between two non-equal currencies on `date`: `1 fromCode = num/den toCode`, plus the asOf and
 * source of the stalest rate record it rests on (`fixed` when both are the base currency, which can't happen here).
 */
function effectiveCrossRate(
	data: LedgerData,
	fromCode: string,
	toCode: string,
	date: string,
): { num: bigint; den: bigint; asOf: string; source: string } {
	const fromRate = getEffectiveFxRate(data, fromCode, date);
	const toRate = getEffectiveFxRate(data, toCode, date);
	const records = [fromRate.record, toRate.record].filter((r): r is FxRateRecord => r !== undefined);
	const governing = records.length > 0 ? records.reduce((a, b) => (a.asOf <= b.asOf ? a : b)) : undefined;
	return {
		num: fromRate.num * toRate.den,
		den: fromRate.den * toRate.num,
		asOf: governing?.asOf ?? date,
		source: governing?.source ?? "fixed",
	};
}

/** Describes how `fromMinor` `fromCur` became `toMinor` `toCur` at `rate` (1 fromCur = num/den toCur). */
function describeConversion(
	fromMinor: bigint,
	fromCur: CurrencyRecord,
	toMinor: bigint,
	toCur: CurrencyRecord,
	rate: { num: bigint; den: bigint; asOf: string; source: string },
): CurrencyConversion {
	return {
		fromCurrency: fromCur.code,
		fromAmountMinor: fromMinor.toString(),
		fromAmountFormatted: formatMinor(fromMinor, fromCur.exponent, fromCur.symbol, fromCur.code, {
			showSign: false,
		}),
		toCurrency: toCur.code,
		toAmountMinor: toMinor.toString(),
		toAmountFormatted: formatMinor(toMinor, toCur.exponent, toCur.symbol, toCur.code, { showSign: false }),
		rateFormatted: formatFxPair(fromCur.code, toCur.code, rate.num, rate.den),
		rateAsOf: rate.asOf,
		rateSource: rate.source,
	};
}

export function convertBetweenCurrencies(
	data: LedgerData,
	amountMinor: bigint,
	fromCode: string,
	toCode: string,
	asOf: string,
): bigint {
	const fromUpper = fromCode.trim().toUpperCase();
	const toUpper = toCode.trim().toUpperCase();
	if (fromUpper === toUpper) return amountMinor;
	const fromCur = getCurrency(data, fromUpper);
	const toCur = getCurrency(data, toUpper);
	const fromRate = getEffectiveFxRate(data, fromUpper, asOf);
	const toRate = getEffectiveFxRate(data, toUpper, asOf);
	// amount_to = amount_from * (fromRate.num / fromRate.den) / (toRate.num / toRate.den) * 10^(toExp - fromExp)
	let num = amountMinor * fromRate.num * toRate.den;
	let den = fromRate.den * toRate.num;
	if (toCur.exponent > fromCur.exponent) {
		num *= pow10(toCur.exponent - fromCur.exponent);
	} else if (fromCur.exponent > toCur.exponent) {
		den *= pow10(fromCur.exponent - toCur.exponent);
	}
	return divRoundHalfAway(num, den);
}

export function resolveAccount(
	accounts: readonly AccountRecord[],
	query: string,
	includeArchived = false,
): AccountRecord {
	const q = query.trim();
	if (!q) throw new Error("Account is required.");
	const pool = includeArchived ? accounts : accounts.filter((a) => !a.archived);
	const byId = accounts.find((a) => a.id === q);
	if (byId) return byId;
	const lower = q.toLowerCase();
	const exact = pool.filter((a) => a.name.toLowerCase() === lower);
	if (exact.length === 1) return exact[0];
	const byLast4 = pool.filter((a) => a.last4 && a.last4 === q);
	const bySub = pool.filter((a) => a.name.toLowerCase().includes(lower));
	const combined = Array.from(new Map([...byLast4, ...bySub].map((a) => [a.id, a])).values());
	if (combined.length === 1) return combined[0];
	if (combined.length > 1) {
		throw new Error(`Ambiguous account "${query}": matches ${combined.map((a) => a.name).join(", ")}.`);
	}
	throw new Error(`Account "${query}" not found.`);
}

export function resolveCategory(
	categories: readonly CategoryRecord[],
	query: string | undefined,
	kind: CategoryKind,
): CategoryRecord {
	const pool = categories.filter((c) => c.kind === kind && !c.archived);
	if (!query || !query.trim()) {
		const fallbackName = kind === "expense" ? "Uncategorized" : "Other Income";
		const fallback = pool.find((c) => c.name.toLowerCase() === fallbackName.toLowerCase()) ?? pool[0];
		if (!fallback) throw new Error(`No ${kind} category available.`);
		return fallback;
	}
	const q = query.trim();
	const byId = categories.find((c) => c.id === q && c.kind === kind);
	if (byId) return byId;
	const lower = q.toLowerCase();
	const exact = pool.filter((c) => c.name.toLowerCase() === lower);
	if (exact.length === 1) return exact[0];
	const partial = pool.filter((c) => c.name.toLowerCase().includes(lower));
	if (partial.length === 1) return partial[0];
	if (partial.length > 1) {
		throw new Error(`Ambiguous category "${query}": matches ${partial.map((c) => c.name).join(", ")}.`);
	}
	throw new Error(`Category "${query}" (${kind}) not found.`);
}

// ---- Double-entry signed account movements ----

/** Returns signed account delta(s) for a single transaction. */
export function txAccountDeltas(tx: TransactionRecord): Array<{ accountId: string; deltaMinor: bigint }> {
	const amt = BigInt(tx.amountMinor);
	switch (tx.kind) {
		case "spend":
			return [{ accountId: tx.accountId, deltaMinor: -amt }];
		case "income":
			return [{ accountId: tx.accountId, deltaMinor: amt }];
		case "transfer":
			return [
				{ accountId: tx.accountId, deltaMinor: -amt },
				{ accountId: tx.toAccountId, deltaMinor: BigInt(tx.toAmountMinor || tx.amountMinor) },
			];
		case "opening":
		case "adjustment":
			return [{ accountId: tx.accountId, deltaMinor: amt }];
		case "reversal":
			if (tx.toAccountId) {
				// Reversal of a transfer: moves funds back from accountId -> toAccountId
				return [
					{ accountId: tx.accountId, deltaMinor: -amt },
					{ accountId: tx.toAccountId, deltaMinor: BigInt(tx.toAmountMinor || tx.amountMinor) },
				];
			}
			return [{ accountId: tx.accountId, deltaMinor: amt }];
	}
}

// ---- Balances & Reports ----

export interface AccountBalanceView {
	account: AccountRecord;
	currency: CurrencyRecord;
	/** Internal signed balance in account currency (debt is negative). */
	signedMinor: bigint;
	/** Natural-positive balance (assets: held, liabilities: owed). */
	balanceMinor: bigint;
	/** Signed base value at `asOf` rates (liabilities negative). */
	signedBaseMinor: bigint;
	/** Natural-positive base value (assets: held, liabilities: owed). */
	baseBalanceMinor: bigint;
	fxMissing: boolean;
}

export interface NetWorthReport {
	asOf: string;
	baseCurrency: CurrencyRecord;
	accounts: AccountBalanceView[];
	assetsBaseMinor: bigint;
	liabilitiesBaseMinor: bigint;
	netWorthBaseMinor: bigint;
}

export function computeNetWorth(data: LedgerData, asOf = todayIso(), rateDate = asOf): NetWorthReport {
	const baseCur = getBaseCurrency(data);
	const signedMap = new Map<string, bigint>();
	for (const acct of data.accounts) signedMap.set(acct.id, 0n);

	for (const tx of data.transactions) {
		if (tx.date > asOf) continue;
		for (const d of txAccountDeltas(tx)) {
			signedMap.set(d.accountId, (signedMap.get(d.accountId) ?? 0n) + d.deltaMinor);
		}
	}

	let assetsBaseMinor = 0n;
	let liabilitiesBaseMinor = 0n;
	const accounts: AccountBalanceView[] = [];

	for (const acct of data.accounts) {
		const cur = data.currencies.find((c) => c.code === acct.currency) ?? {
			code: acct.currency,
			name: acct.currency,
			symbol: acct.currency,
			exponent: 2,
			kind: "fiat" as const,
		};
		const signedMinor = signedMap.get(acct.id) ?? 0n;
		const isLiability = acct.accountType === "liability";
		const balanceMinor = isLiability ? -signedMinor : signedMinor;

		let signedBaseMinor = 0n;
		let fxMissing = false;
		if (cur.code === baseCur.code) {
			signedBaseMinor = signedMinor;
		} else {
			try {
				const rate = getEffectiveFxRate(data, cur.code, rateDate);
				signedBaseMinor = convertToBaseMinor(signedMinor, cur.exponent, baseCur.exponent, rate.num, rate.den);
			} catch {
				fxMissing = true;
			}
		}

		const baseBalanceMinor = isLiability ? -signedBaseMinor : signedBaseMinor;
		if (isLiability) {
			liabilitiesBaseMinor += baseBalanceMinor;
		} else {
			assetsBaseMinor += signedBaseMinor;
		}

		accounts.push({
			account: acct,
			currency: cur,
			signedMinor,
			balanceMinor,
			signedBaseMinor,
			baseBalanceMinor,
			fxMissing,
		});
	}

	accounts.sort((a, b) => {
		if (a.account.archived !== b.account.archived) return a.account.archived ? 1 : -1;
		if (b.baseBalanceMinor !== a.baseBalanceMinor) return b.baseBalanceMinor > a.baseBalanceMinor ? 1 : -1;
		return a.account.name.localeCompare(b.account.name);
	});

	return {
		asOf,
		baseCurrency: baseCur,
		accounts,
		assetsBaseMinor,
		liabilitiesBaseMinor,
		netWorthBaseMinor: assetsBaseMinor - liabilitiesBaseMinor,
	};
}

export interface NetWorthPoint {
	date: string;
	netWorthMinor: bigint;
}

/**
 * Daily net worth series up to `today`, valued at `today`'s FX rates so the chart
 * shows money moving rather than rate edits (matches BloodMoney).
 */
export function computeNetWorthSeries(data: LedgerData, maxDays = 30, today = todayIso()): NetWorthPoint[] {
	const baseCur = getBaseCurrency(data);
	const eligible = data.transactions.filter((tx) => tx.date <= today);
	if (eligible.length === 0) {
		return [{ date: today, netWorthMinor: 0n }];
	}
	const earliestDate = eligible.reduce((min, tx) => (tx.date < min ? tx.date : min), today);
	const windowStart = addDaysIso(today, -(maxDays - 1));
	const startDate = earliestDate > windowStart ? earliestDate : windowStart;

	// Pre-resolve today's rates per account
	const acctMeta = new Map<string, { exp: number; rateNum: bigint; rateDen: bigint; hasRate: boolean }>();
	for (const acct of data.accounts) {
		const cur = data.currencies.find((c) => c.code === acct.currency);
		const exp = cur?.exponent ?? 2;
		if (acct.currency === baseCur.code) {
			acctMeta.set(acct.id, { exp, rateNum: 1n, rateDen: 1n, hasRate: true });
		} else {
			try {
				const r = getEffectiveFxRate(data, acct.currency, today);
				acctMeta.set(acct.id, { exp, rateNum: r.num, rateDen: r.den, hasRate: true });
			} catch {
				acctMeta.set(acct.id, { exp, rateNum: 0n, rateDen: 1n, hasRate: false });
			}
		}
	}

	// Group tx deltas by date
	const byDate = new Map<string, Array<{ accountId: string; deltaMinor: bigint }>>();
	const running = new Map<string, bigint>();
	for (const acct of data.accounts) running.set(acct.id, 0n);

	for (const tx of eligible) {
		const deltas = txAccountDeltas(tx);
		if (tx.date < startDate) {
			for (const d of deltas) {
				running.set(d.accountId, (running.get(d.accountId) ?? 0n) + d.deltaMinor);
			}
		} else {
			let list = byDate.get(tx.date);
			if (!list) {
				list = [];
				byDate.set(tx.date, list);
			}
			list.push(...deltas);
		}
	}

	const points: NetWorthPoint[] = [];
	let cur = startDate;
	while (cur <= today) {
		const dayDeltas = byDate.get(cur);
		if (dayDeltas) {
			for (const d of dayDeltas) {
				running.set(d.accountId, (running.get(d.accountId) ?? 0n) + d.deltaMinor);
			}
		}
		let total = 0n;
		for (const [acctId, bal] of running.entries()) {
			const meta = acctMeta.get(acctId);
			if (!meta || !meta.hasRate || bal === 0n) continue;
			total += convertToBaseMinor(bal, meta.exp, baseCur.exponent, meta.rateNum, meta.rateDen);
		}
		points.push({ date: cur, netWorthMinor: total });
		cur = addDaysIso(cur, 1);
	}
	return points;
}

export interface CashflowReport {
	from: string;
	to: string;
	baseCurrency: CurrencyRecord;
	incomeMinor: bigint;
	expenseMinor: bigint;
	netMinor: bigint;
	adjustmentMinor: bigint;
	txCount: number;
}

export function computeCashflow(data: LedgerData, from: string, to: string): CashflowReport {
	const baseCur = getBaseCurrency(data);
	let incomeMinor = 0n;
	let expenseMinor = 0n;
	let adjustmentMinor = 0n;
	let txCount = 0;

	for (const tx of data.transactions) {
		if (tx.voided || tx.kind === "reversal") continue;
		if (tx.date < from || tx.date > to) continue;
		const baseAmt = BigInt(tx.baseAmountMinor);
		if (tx.kind === "income") {
			incomeMinor += baseAmt;
			txCount++;
		} else if (tx.kind === "spend") {
			expenseMinor += baseAmt;
			txCount++;
		} else if (tx.kind === "adjustment") {
			adjustmentMinor += baseAmt;
		}
	}

	return {
		from,
		to,
		baseCurrency: baseCur,
		incomeMinor,
		expenseMinor,
		netMinor: incomeMinor - expenseMinor,
		adjustmentMinor,
		txCount,
	};
}

export interface DailyCashflowPoint {
	date: string;
	incomeMinor: bigint;
	expenseMinor: bigint;
}

export function computeDailyCashflowSeries(data: LedgerData, maxDays = 30, today = todayIso()): DailyCashflowPoint[] {
	const eligible = data.transactions.filter(
		(tx) => !tx.voided && (tx.kind === "spend" || tx.kind === "income") && tx.date <= today,
	);
	const earliestDate = eligible.reduce((min, tx) => (tx.date < min ? tx.date : min), today);
	const windowStart = addDaysIso(today, -(maxDays - 1));
	const startDate = earliestDate > windowStart ? earliestDate : windowStart;

	const map = new Map<string, { inc: bigint; exp: bigint }>();
	for (const tx of eligible) {
		if (tx.date < startDate) continue;
		const slot = map.get(tx.date) ?? { inc: 0n, exp: 0n };
		const b = BigInt(tx.baseAmountMinor);
		if (tx.kind === "income") slot.inc += b;
		else slot.exp += b;
		map.set(tx.date, slot);
	}

	const points: DailyCashflowPoint[] = [];
	let cur = startDate;
	while (cur <= today) {
		const slot = map.get(cur);
		points.push({ date: cur, incomeMinor: slot?.inc ?? 0n, expenseMinor: slot?.exp ?? 0n });
		cur = addDaysIso(cur, 1);
	}
	return points;
}

export interface CategoryReportRow {
	category: CategoryRecord;
	amountMinor: bigint;
	shareBps: number;
	txCount: number;
}

export interface CategoryReport {
	from: string;
	to: string;
	kind: CategoryKind;
	baseCurrency: CurrencyRecord;
	totalMinor: bigint;
	rows: CategoryReportRow[];
}

export function computeCategoryReport(data: LedgerData, kind: CategoryKind, from: string, to: string): CategoryReport {
	const baseCur = getBaseCurrency(data);
	const txKind = kind === "expense" ? "spend" : "income";
	const catMap = new Map(data.categories.map((c) => [c.id, c]));
	const totals = new Map<string, { amount: bigint; count: number }>();
	let totalMinor = 0n;

	for (const tx of data.transactions) {
		if (tx.voided || tx.kind !== txKind) continue;
		if (tx.date < from || tx.date > to) continue;
		const amt = BigInt(tx.baseAmountMinor);
		totalMinor += amt;
		const prev = totals.get(tx.categoryId) ?? { amount: 0n, count: 0 };
		totals.set(tx.categoryId, { amount: prev.amount + amt, count: prev.count + 1 });
	}

	const rows: CategoryReportRow[] = [];
	for (const [catId, agg] of totals.entries()) {
		const category = catMap.get(catId) ?? {
			id: catId || "cat-uncategorized",
			name: kind === "expense" ? "Uncategorized" : "Other Income",
			kind,
			groupName: "Other",
			icon: "tag",
			color: "gray" as const,
			archived: false,
		};
		const shareBps = totalMinor > 0n ? Number(divRoundHalfAway(agg.amount * 10000n, totalMinor)) : 0;
		rows.push({ category, amountMinor: agg.amount, shareBps, txCount: agg.count });
	}

	rows.sort((a, b) =>
		b.amountMinor > a.amountMinor
			? 1
			: b.amountMinor < a.amountMinor
				? -1
				: a.category.name.localeCompare(b.category.name),
	);

	return { from, to, kind, baseCurrency: baseCur, totalMinor, rows };
}

export interface MonthlyAvgReport {
	fromMonth: string;
	toMonth: string;
	partial: boolean;
	monthsCounted: number;
	baseCurrency: CurrencyRecord;
	totalExpenseMinor: bigint;
	totalIncomeMinor: bigint;
	avgMonthlyExpenseMinor: bigint;
	avgMonthlyIncomeMinor: bigint;
}

export function computeMonthlyAvg(data: LedgerData, today = todayIso()): MonthlyAvgReport {
	const baseCur = getBaseCurrency(data);
	const currentMonth = today.slice(0, 7);
	const byMonth = new Map<string, { inc: bigint; exp: bigint }>();

	for (const tx of data.transactions) {
		if (tx.voided || (tx.kind !== "spend" && tx.kind !== "income")) continue;
		if (tx.date > today) continue;
		const m = tx.date.slice(0, 7);
		const slot = byMonth.get(m) ?? { inc: 0n, exp: 0n };
		const b = BigInt(tx.baseAmountMinor);
		if (tx.kind === "income") slot.inc += b;
		else slot.exp += b;
		byMonth.set(m, slot);
	}

	const finishedMonths = Array.from(byMonth.keys())
		.filter((m) => m < currentMonth)
		.sort()
		.slice(-12);

	const useMonths = finishedMonths.length > 0 ? finishedMonths : [currentMonth];
	const partial = finishedMonths.length === 0;

	let totalExpenseMinor = 0n;
	let totalIncomeMinor = 0n;
	for (const m of useMonths) {
		const slot = byMonth.get(m);
		if (slot) {
			totalExpenseMinor += slot.exp;
			totalIncomeMinor += slot.inc;
		}
	}

	const count = BigInt(useMonths.length);
	return {
		fromMonth: useMonths[0],
		toMonth: useMonths[useMonths.length - 1],
		partial,
		monthsCounted: useMonths.length,
		baseCurrency: baseCur,
		totalExpenseMinor,
		totalIncomeMinor,
		avgMonthlyExpenseMinor: divRoundHalfAway(totalExpenseMinor, count),
		avgMonthlyIncomeMinor: divRoundHalfAway(totalIncomeMinor, count),
	};
}

// ---- Atomic mutations (pure functions returning updated LedgerData + result) ----

function checkIdempotency(
	data: LedgerData,
	key: string | undefined,
	expectedKind: TransactionRecord["kind"],
	expectedAccountId: string,
	expectedAmountMinor: string,
): TransactionRecord | undefined {
	if (!key || !key.trim()) return undefined;
	const existing = data.transactions.find((t) => t.idempotencyKey === key.trim());
	if (!existing) return undefined;
	if (
		existing.kind !== expectedKind ||
		existing.accountId !== expectedAccountId ||
		existing.amountMinor !== expectedAmountMinor
	) {
		throw new Error(`Idempotency conflict: key "${key}" was already used for a different transaction.`);
	}
	return existing;
}

export function applyRecordSpend(
	data: LedgerData,
	input: {
		accountId: string;
		categoryId?: string;
		amount: string;
		currency?: string;
		payee?: string;
		note?: string;
		date?: string;
		actor?: string;
		idempotencyKey?: string;
		dryRun?: boolean;
	},
): {
	next: LedgerData;
	transaction: TransactionRecord;
	duplicated: boolean;
	dryRun: boolean;
	conversion?: CurrencyConversion;
} {
	const date = assertIsoDate(input.date ?? todayIso());
	const account = resolveAccount(data.accounts, input.accountId, false);
	const acctCur = getCurrency(data, account.currency);
	const baseCur = getBaseCurrency(data);
	const category = resolveCategory(data.categories, input.categoryId, "expense");

	const inputCurCode = (input.currency ?? account.currency).trim().toUpperCase();
	const inputCur = getCurrency(data, inputCurCode);
	const rawMinor = parseDecimalToMinor(input.amount, inputCur.exponent);

	let acctAmountMinor = rawMinor;
	let note = (input.note ?? "").trim();
	let conversion: CurrencyConversion | undefined;

	if (inputCur.code !== acctCur.code) {
		acctAmountMinor = convertBetweenCurrencies(data, rawMinor, inputCur.code, acctCur.code, date);
		const origTag = formatMinor(rawMinor, inputCur.exponent, inputCur.symbol, inputCur.code, { showSign: false });
		note = note ? `${origTag} · ${note}` : origTag;
		conversion = describeConversion(
			rawMinor,
			inputCur,
			acctAmountMinor,
			acctCur,
			effectiveCrossRate(data, inputCur.code, acctCur.code, date),
		);
	}

	const dup = checkIdempotency(data, input.idempotencyKey, "spend", account.id, acctAmountMinor.toString());
	if (dup) {
		return {
			next: data,
			transaction: dup,
			duplicated: true,
			dryRun: false,
			...(conversion !== undefined ? { conversion } : {}),
		};
	}

	const baseRate = getEffectiveFxRate(data, acctCur.code, date);
	const baseAmountMinor = convertToBaseMinor(
		acctAmountMinor,
		acctCur.exponent,
		baseCur.exponent,
		baseRate.num,
		baseRate.den,
	);

	const tx: TransactionRecord = {
		id: input.dryRun ? "" : `tx-${uuidv7()}`,
		seq: data.nextSeq,
		date,
		kind: "spend",
		amountMinor: acctAmountMinor.toString(),
		currency: acctCur.code,
		baseAmountMinor: baseAmountMinor.toString(),
		accountId: account.id,
		toAccountId: "",
		toAmountMinor: "",
		toCurrency: "",
		categoryId: category.id,
		payee: (input.payee ?? "").trim() || category.name,
		note,
		source: "manual",
		actor: input.actor ?? "app",
		reconciled: false,
		voided: false,
		voidsTxId: "",
		idempotencyKey: (input.idempotencyKey ?? "").trim(),
	};

	if (input.dryRun) {
		return {
			next: data,
			transaction: tx,
			duplicated: false,
			dryRun: true,
			...(conversion !== undefined ? { conversion } : {}),
		};
	}

	return {
		next: { ...data, nextSeq: data.nextSeq + 1, transactions: [...data.transactions, tx] },
		transaction: tx,
		duplicated: false,
		dryRun: false,
		...(conversion !== undefined ? { conversion } : {}),
	};
}

export function applyRecordIncome(
	data: LedgerData,
	input: {
		accountId: string;
		categoryId?: string;
		amount: string;
		currency?: string;
		payee?: string;
		note?: string;
		date?: string;
		actor?: string;
		idempotencyKey?: string;
	},
): { next: LedgerData; transaction: TransactionRecord; duplicated: boolean } {
	const date = assertIsoDate(input.date ?? todayIso());
	const account = resolveAccount(data.accounts, input.accountId, false);
	const acctCur = getCurrency(data, account.currency);
	const baseCur = getBaseCurrency(data);
	const category = resolveCategory(data.categories, input.categoryId, "income");

	const inputCurCode = (input.currency ?? account.currency).trim().toUpperCase();
	const inputCur = getCurrency(data, inputCurCode);
	const rawMinor = parseDecimalToMinor(input.amount, inputCur.exponent);

	let acctAmountMinor = rawMinor;
	let note = (input.note ?? "").trim();
	if (inputCur.code !== acctCur.code) {
		acctAmountMinor = convertBetweenCurrencies(data, rawMinor, inputCur.code, acctCur.code, date);
		const origTag = formatMinor(rawMinor, inputCur.exponent, inputCur.symbol, inputCur.code, { showSign: false });
		note = note ? `${origTag} · ${note}` : origTag;
	}

	const dup = checkIdempotency(data, input.idempotencyKey, "income", account.id, acctAmountMinor.toString());
	if (dup) return { next: data, transaction: dup, duplicated: true };

	const baseRate = getEffectiveFxRate(data, acctCur.code, date);
	const baseAmountMinor = convertToBaseMinor(
		acctAmountMinor,
		acctCur.exponent,
		baseCur.exponent,
		baseRate.num,
		baseRate.den,
	);

	const tx: TransactionRecord = {
		id: `tx-${uuidv7()}`,
		seq: data.nextSeq,
		date,
		kind: "income",
		amountMinor: acctAmountMinor.toString(),
		currency: acctCur.code,
		baseAmountMinor: baseAmountMinor.toString(),
		accountId: account.id,
		toAccountId: "",
		toAmountMinor: "",
		toCurrency: "",
		categoryId: category.id,
		payee: (input.payee ?? "").trim() || category.name,
		note,
		source: "manual",
		actor: input.actor ?? "app",
		reconciled: false,
		voided: false,
		voidsTxId: "",
		idempotencyKey: (input.idempotencyKey ?? "").trim(),
	};

	return {
		next: { ...data, nextSeq: data.nextSeq + 1, transactions: [...data.transactions, tx] },
		transaction: tx,
		duplicated: false,
	};
}

export function applyRecordTransfer(
	data: LedgerData,
	input: {
		fromAccountId: string;
		toAccountId: string;
		amount: string;
		toAmount?: string;
		payee?: string;
		note?: string;
		date?: string;
		actor?: string;
		idempotencyKey?: string;
		dryRun?: boolean;
	},
): {
	next: LedgerData;
	transaction: TransactionRecord;
	duplicated: boolean;
	dryRun: boolean;
	conversion?: CurrencyConversion;
} {
	const date = assertIsoDate(input.date ?? todayIso());
	const fromAcct = resolveAccount(data.accounts, input.fromAccountId, false);
	const toAcct = resolveAccount(data.accounts, input.toAccountId, false);
	if (fromAcct.id === toAcct.id) {
		throw new Error("Transfer requires two distinct accounts.");
	}
	const fromCur = getCurrency(data, fromAcct.currency);
	const toCur = getCurrency(data, toAcct.currency);
	const baseCur = getBaseCurrency(data);

	const fromMinor = parseDecimalToMinor(input.amount, fromCur.exponent);
	const givenToAmount = Boolean(input.toAmount?.trim());
	let toMinor: bigint;
	if (givenToAmount) {
		toMinor = parseDecimalToMinor(input.toAmount as string, toCur.exponent);
	} else if (fromCur.code === toCur.code) {
		toMinor = fromMinor;
	} else {
		toMinor = convertBetweenCurrencies(data, fromMinor, fromCur.code, toCur.code, date);
	}

	let conversion: CurrencyConversion | undefined;
	if (fromCur.code !== toCur.code) {
		const rate = givenToAmount
			? {
					// The rate the two given amounts imply: 1 fromCur = (toMinor * 10^fromExp) / (fromMinor * 10^toExp) toCur.
					num: toMinor * pow10(fromCur.exponent),
					den: fromMinor * pow10(toCur.exponent),
					asOf: date,
					source: "implied",
				}
			: effectiveCrossRate(data, fromCur.code, toCur.code, date);
		conversion = describeConversion(fromMinor, fromCur, toMinor, toCur, rate);
	}

	const dup = checkIdempotency(data, input.idempotencyKey, "transfer", fromAcct.id, fromMinor.toString());
	if (dup) {
		return {
			next: data,
			transaction: dup,
			duplicated: true,
			dryRun: false,
			...(conversion !== undefined ? { conversion } : {}),
		};
	}

	const fromRate = getEffectiveFxRate(data, fromCur.code, date);
	const baseAmountMinor = convertToBaseMinor(
		fromMinor,
		fromCur.exponent,
		baseCur.exponent,
		fromRate.num,
		fromRate.den,
	);

	const tx: TransactionRecord = {
		id: input.dryRun ? "" : `tx-${uuidv7()}`,
		seq: data.nextSeq,
		date,
		kind: "transfer",
		amountMinor: fromMinor.toString(),
		currency: fromCur.code,
		baseAmountMinor: baseAmountMinor.toString(),
		accountId: fromAcct.id,
		toAccountId: toAcct.id,
		toAmountMinor: toMinor.toString(),
		toCurrency: toCur.code,
		categoryId: "",
		payee: (input.payee ?? "").trim(),
		note: (input.note ?? "").trim(),
		source: "manual",
		actor: input.actor ?? "app",
		reconciled: false,
		voided: false,
		voidsTxId: "",
		idempotencyKey: (input.idempotencyKey ?? "").trim(),
	};

	if (input.dryRun) {
		return {
			next: data,
			transaction: tx,
			duplicated: false,
			dryRun: true,
			...(conversion !== undefined ? { conversion } : {}),
		};
	}

	return {
		next: { ...data, nextSeq: data.nextSeq + 1, transactions: [...data.transactions, tx] },
		transaction: tx,
		duplicated: false,
		dryRun: false,
		...(conversion !== undefined ? { conversion } : {}),
	};
}

export function applyVoidTx(
	data: LedgerData,
	input: { txId: string; note?: string; actor?: string },
): { next: LedgerData; reversal: TransactionRecord; voidedTxId: string } {
	const orig = data.transactions.find((t) => t.id === input.txId || String(t.seq) === input.txId);
	if (!orig) throw new Error(`Transaction "${input.txId}" not found.`);
	if (orig.voided) throw new Error(`Transaction #${orig.seq} is already voided.`);
	if (orig.kind === "reversal") throw new Error("Cannot void a reversal entry.");

	const noteBody = (input.note ?? "").trim();
	const reversalNote = noteBody ? `Void #${orig.seq}: ${noteBody}` : `Void #${orig.seq}`;

	let reversal: TransactionRecord;
	if (orig.kind === "transfer") {
		reversal = {
			id: `tx-${uuidv7()}`,
			seq: data.nextSeq,
			date: orig.date,
			kind: "reversal",
			amountMinor: orig.toAmountMinor || orig.amountMinor,
			currency: orig.toCurrency || orig.currency,
			baseAmountMinor: orig.baseAmountMinor,
			accountId: orig.toAccountId,
			toAccountId: orig.accountId,
			toAmountMinor: orig.amountMinor,
			toCurrency: orig.currency,
			categoryId: "",
			payee: `Void: ${orig.payee || "transfer"}`,
			note: reversalNote,
			source: "reversal",
			actor: input.actor ?? "app",
			reconciled: false,
			voided: false,
			voidsTxId: orig.id,
			idempotencyKey: "",
		};
	} else {
		const origAmt = BigInt(orig.amountMinor);
		// Reversal signed delta on accountId must cancel original's signed delta:
		// spend had -amt -> reversal +amt
		// income had +amt -> reversal -amt
		// opening/adjustment had +amt -> reversal -amt
		const revSigned = orig.kind === "spend" ? origAmt : -origAmt;
		reversal = {
			id: `tx-${uuidv7()}`,
			seq: data.nextSeq,
			date: orig.date,
			kind: "reversal",
			amountMinor: revSigned.toString(),
			currency: orig.currency,
			baseAmountMinor: (-BigInt(orig.baseAmountMinor)).toString(),
			accountId: orig.accountId,
			toAccountId: "",
			toAmountMinor: "",
			toCurrency: "",
			categoryId: orig.categoryId,
			payee: `Void: ${orig.payee || orig.kind}`,
			note: reversalNote,
			source: "reversal",
			actor: input.actor ?? "app",
			reconciled: false,
			voided: false,
			voidsTxId: orig.id,
			idempotencyKey: "",
		};
	}

	const transactions = data.transactions.map((t) => (t.id === orig.id ? { ...t, voided: true } : t));
	transactions.push(reversal);

	return {
		next: { ...data, nextSeq: data.nextSeq + 1, transactions },
		reversal,
		voidedTxId: orig.id,
	};
}

export function applySetBalance(
	data: LedgerData,
	input: {
		accountId: string;
		target: string;
		date?: string;
		note?: string;
		actor?: string;
		dryRun?: boolean;
	},
): {
	next: LedgerData;
	currentMinor: bigint;
	targetMinor: bigint;
	deltaMinor: bigint;
	currency: CurrencyRecord;
	dryRun: boolean;
	adjustmentTx?: TransactionRecord;
} {
	const date = assertIsoDate(input.date ?? todayIso());
	const account = resolveAccount(data.accounts, input.accountId, true);
	const cur = getCurrency(data, account.currency);
	const baseCur = getBaseCurrency(data);
	const isLiability = account.accountType === "liability";

	const naturalTarget = parseDecimalToMinor(input.target, cur.exponent, {
		allowNegative: !isLiability,
		allowZero: true,
	});
	const nw = computeNetWorth(data, date);
	const view = nw.accounts.find((a) => a.account.id === account.id);
	const currentNatural = view?.balanceMinor ?? 0n;
	const currentSigned = view?.signedMinor ?? 0n;
	const targetSigned = isLiability ? -naturalTarget : naturalTarget;
	const signedDelta = targetSigned - currentSigned;
	const naturalDelta = naturalTarget - currentNatural;

	if (input.dryRun) {
		return {
			next: data,
			currentMinor: currentNatural,
			targetMinor: naturalTarget,
			deltaMinor: naturalDelta,
			currency: cur,
			dryRun: true,
		};
	}

	const snapshot: BalanceSnapshotRecord = {
		id: `snap-${uuidv7()}`,
		accountId: account.id,
		date,
		targetMinor: naturalTarget.toString(),
		deltaMinor: signedDelta.toString(),
		note: (input.note ?? "").trim(),
	};

	if (signedDelta === 0n) {
		return {
			next: { ...data, snapshots: [...data.snapshots, snapshot] },
			currentMinor: currentNatural,
			targetMinor: naturalTarget,
			deltaMinor: 0n,
			currency: cur,
			dryRun: false,
		};
	}

	let baseDelta = 0n;
	if (cur.code === baseCur.code) {
		baseDelta = signedDelta;
	} else {
		const rate = getEffectiveFxRate(data, cur.code, date);
		baseDelta = convertToBaseMinor(signedDelta, cur.exponent, baseCur.exponent, rate.num, rate.den);
	}

	const adjustmentTx: TransactionRecord = {
		id: `tx-${uuidv7()}`,
		seq: data.nextSeq,
		date,
		kind: "adjustment",
		amountMinor: signedDelta.toString(),
		currency: cur.code,
		baseAmountMinor: baseDelta.toString(),
		accountId: account.id,
		toAccountId: "",
		toAmountMinor: "",
		toCurrency: "",
		categoryId: "",
		payee: "Balance Adjustment",
		note: (input.note ?? "").trim(),
		source: "balance_adjustment",
		actor: input.actor ?? "app",
		reconciled: false,
		voided: false,
		voidsTxId: "",
		idempotencyKey: "",
	};

	return {
		next: {
			...data,
			nextSeq: data.nextSeq + 1,
			transactions: [...data.transactions, adjustmentTx],
			snapshots: [...data.snapshots, snapshot],
		},
		currentMinor: currentNatural,
		targetMinor: naturalTarget,
		deltaMinor: naturalDelta,
		currency: cur,
		dryRun: false,
		adjustmentTx,
	};
}

export function applyReconcileBalance(
	data: LedgerData,
	input: { accountId: string; target: string; date?: string },
): {
	next: LedgerData;
	matched: boolean;
	bookMinor: bigint;
	targetMinor: bigint;
	diffMinor: bigint;
	currency: CurrencyRecord;
	reconciledCount: number;
} {
	const date = assertIsoDate(input.date ?? todayIso());
	const account = resolveAccount(data.accounts, input.accountId, true);
	const cur = getCurrency(data, account.currency);
	const isLiability = account.accountType === "liability";
	const targetMinor = parseDecimalToMinor(input.target, cur.exponent, {
		allowNegative: !isLiability,
		allowZero: true,
	});
	const nw = computeNetWorth(data, date);
	const bookMinor = nw.accounts.find((a) => a.account.id === account.id)?.balanceMinor ?? 0n;
	const diffMinor = targetMinor - bookMinor;

	if (diffMinor !== 0n) {
		return {
			next: data,
			matched: false,
			bookMinor,
			targetMinor,
			diffMinor,
			currency: cur,
			reconciledCount: 0,
		};
	}

	let reconciledCount = 0;
	const transactions = data.transactions.map((tx) => {
		if (!tx.reconciled && tx.date <= date && (tx.accountId === account.id || tx.toAccountId === account.id)) {
			reconciledCount++;
			return { ...tx, reconciled: true };
		}
		return tx;
	});

	const accounts = data.accounts.map((a) => (a.id === account.id ? { ...a, lastReconciledAt: date } : a));

	return {
		next: { ...data, accounts, transactions },
		matched: true,
		bookMinor,
		targetMinor,
		diffMinor: 0n,
		currency: cur,
		reconciledCount,
	};
}

export function applyAddAccount(
	data: LedgerData,
	input: {
		name: string;
		accountType: AccountType;
		currency: string;
		institution?: string;
		last4?: string;
		openingBalance?: string;
		date?: string;
		actor?: string;
	},
): { next: LedgerData; account: AccountRecord; openingTx?: TransactionRecord } {
	const name = input.name.trim();
	if (!name) throw new Error("Account name is required.");
	if (data.accounts.some((a) => a.name.toLowerCase() === name.toLowerCase())) {
		throw new Error(`An account named "${name}" already exists.`);
	}
	const cur = getCurrency(data, input.currency);
	const baseCur = getBaseCurrency(data);

	const account: AccountRecord = {
		id: `acct-${uuidv7()}`,
		name,
		accountType: input.accountType,
		currency: cur.code,
		institution: (input.institution ?? "").trim(),
		last4: (input.last4 ?? "").trim(),
		archived: false,
		lastReconciledAt: "",
	};

	let openingTx: TransactionRecord | undefined;
	let nextSeq = data.nextSeq;
	const transactions = [...data.transactions];

	if (input.openingBalance?.trim()) {
		const date = assertIsoDate(input.date ?? todayIso());
		const isLiability = input.accountType === "liability";
		const natural = parseDecimalToMinor(input.openingBalance, cur.exponent, {
			allowNegative: !isLiability,
			allowZero: true,
		});
		if (natural !== 0n) {
			const signed = isLiability ? -natural : natural;
			let baseAmt = 0n;
			if (cur.code === baseCur.code) {
				baseAmt = signed;
			} else {
				const rate = getEffectiveFxRate(data, cur.code, date);
				baseAmt = convertToBaseMinor(signed, cur.exponent, baseCur.exponent, rate.num, rate.den);
			}
			openingTx = {
				id: `tx-${uuidv7()}`,
				seq: nextSeq++,
				date,
				kind: "opening",
				amountMinor: signed.toString(),
				currency: cur.code,
				baseAmountMinor: baseAmt.toString(),
				accountId: account.id,
				toAccountId: "",
				toAmountMinor: "",
				toCurrency: "",
				categoryId: "",
				payee: "Opening Balance",
				note: "",
				source: "opening_balance",
				actor: input.actor ?? "app",
				reconciled: false,
				voided: false,
				voidsTxId: "",
				idempotencyKey: "",
			};
			transactions.push(openingTx);
		}
	}

	return {
		next: { ...data, nextSeq, accounts: [...data.accounts, account], transactions },
		account,
		openingTx,
	};
}

export function applyRenameAccount(
	data: LedgerData,
	input: { accountId: string; name: string },
): { next: LedgerData; account: AccountRecord } {
	const name = input.name.trim();
	if (!name) throw new Error("Account name is required.");
	const target = resolveAccount(data.accounts, input.accountId, true);
	if (data.accounts.some((a) => a.id !== target.id && a.name.toLowerCase() === name.toLowerCase())) {
		throw new Error(`An account named "${name}" already exists.`);
	}
	const updated = { ...target, name };
	return {
		next: { ...data, accounts: data.accounts.map((a) => (a.id === target.id ? updated : a)) },
		account: updated,
	};
}

export function applySetAccountArchived(
	data: LedgerData,
	input: { accountId: string; archived: boolean },
): { next: LedgerData; account: AccountRecord } {
	const target = resolveAccount(data.accounts, input.accountId, true);
	const updated = { ...target, archived: input.archived };
	return {
		next: { ...data, accounts: data.accounts.map((a) => (a.id === target.id ? updated : a)) },
		account: updated,
	};
}

export function applyAddCategory(
	data: LedgerData,
	input: { name: string; kind: CategoryKind; groupName?: string; icon?: string; color?: CategoryColor },
): { next: LedgerData; category: CategoryRecord } {
	const name = input.name.trim();
	if (!name) throw new Error("Category name is required.");
	if (data.categories.some((c) => c.kind === input.kind && c.name.toLowerCase() === name.toLowerCase())) {
		throw new Error(`Category "${name}" (${input.kind}) already exists.`);
	}
	const category: CategoryRecord = {
		id: `cat-${uuidv7()}`,
		name,
		kind: input.kind,
		groupName: (input.groupName ?? "").trim() || (input.kind === "income" ? "Income" : "Other"),
		icon: (input.icon ?? "").trim() || (input.kind === "income" ? "banknote" : "tag"),
		color: input.color ?? (input.kind === "income" ? "green" : "blue"),
		archived: false,
	};
	return {
		next: { ...data, categories: [...data.categories, category] },
		category,
	};
}

export function applyStyleCategory(
	data: LedgerData,
	input: { categoryId: string; name?: string; groupName?: string; icon?: string; color?: CategoryColor },
): { next: LedgerData; category: CategoryRecord } {
	const existing = data.categories.find(
		(c) => c.id === input.categoryId || c.name.toLowerCase() === input.categoryId.trim().toLowerCase(),
	);
	if (!existing) throw new Error(`Category "${input.categoryId}" not found.`);
	const nextName = input.name !== undefined ? input.name.trim() : existing.name;
	if (!nextName) throw new Error("Category name cannot be empty.");
	if (
		nextName.toLowerCase() !== existing.name.toLowerCase() &&
		data.categories.some(
			(c) => c.id !== existing.id && c.kind === existing.kind && c.name.toLowerCase() === nextName.toLowerCase(),
		)
	) {
		throw new Error(`Category "${nextName}" (${existing.kind}) already exists.`);
	}
	const updated: CategoryRecord = {
		...existing,
		name: nextName,
		groupName: input.groupName !== undefined ? input.groupName.trim() || existing.groupName : existing.groupName,
		icon: input.icon !== undefined ? input.icon.trim() || existing.icon : existing.icon,
		color: input.color ?? existing.color,
	};
	return {
		next: { ...data, categories: data.categories.map((c) => (c.id === existing.id ? updated : c)) },
		category: updated,
	};
}

export function applyAddCurrency(
	data: LedgerData,
	input: { code: string; name: string; symbol: string; exponent: number; kind: CurrencyKind },
): { next: LedgerData; currency: CurrencyRecord } {
	const code = input.code.trim().toUpperCase();
	if (!/^[A-Z0-9]{2,10}$/.test(code)) {
		throw new Error(`Invalid currency code "${input.code}": use 2-10 letters/digits.`);
	}
	if (data.currencies.some((c) => c.code === code)) {
		throw new Error(`Currency "${code}" already exists.`);
	}
	const currency: CurrencyRecord = {
		code,
		name: input.name.trim() || code,
		symbol: input.symbol.trim() || code,
		exponent: input.exponent,
		kind: input.kind,
	};
	const currencies = [...data.currencies, currency].sort((a, b) => a.code.localeCompare(b.code));
	return { next: { ...data, currencies }, currency };
}

export function applyRemoveCurrency(data: LedgerData, codeRaw: string): LedgerData {
	const code = codeRaw.trim().toUpperCase();
	if (code === data.baseCurrency) {
		throw new Error(`Cannot remove the base currency (${code}).`);
	}
	if (!data.currencies.some((c) => c.code === code)) {
		throw new Error(`Currency "${code}" not found.`);
	}
	if (data.accounts.some((a) => a.currency === code)) {
		throw new Error(`Cannot remove ${code}: one or more accounts use it.`);
	}
	return {
		...data,
		currencies: data.currencies.filter((c) => c.code !== code),
		fxRates: data.fxRates.filter((r) => r.quoteCurrency !== code),
	};
}

export function applySetFxRate(
	data: LedgerData,
	input: { code: string; rate: string; asOf?: string; source?: string },
): { next: LedgerData; fxRate: FxRateRecord } {
	const code = input.code.trim().toUpperCase();
	if (code === data.baseCurrency) {
		throw new Error(`Cannot set an exchange rate for the base currency (${code}).`);
	}
	getCurrency(data, code);
	const asOf = assertIsoDate(input.asOf ?? todayIso(), "as_of date");
	const { num, den } = parseRateToFraction(input.rate);

	const fxRate: FxRateRecord = {
		id: `fx-${uuidv7()}`,
		quoteCurrency: code,
		rateNum: num.toString(),
		rateDen: den.toString(),
		asOf,
		source: (input.source ?? "app").trim() || "app",
	};

	// Replace any existing rate for the same quote currency on the exact same date
	const filtered = data.fxRates.filter((r) => !(r.quoteCurrency === code && r.asOf === asOf));
	return {
		next: { ...data, fxRates: [...filtered, fxRate] },
		fxRate,
	};
}
