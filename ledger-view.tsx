// Main interactive BloodMoney-inspired UI for `petriakovenko.ledger.ledger`.
import { type ThingViewProps, useAction } from "@earendil-works/pi-roam/v1/web";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
	addDaysIso,
	CATEGORY_COLORS,
	CATEGORY_ICONS,
	computeCashflow,
	computeCategoryReport,
	computeDailyCashflowSeries,
	computeMonthlyAvg,
	computeNetWorth,
	computeNetWorthSeries,
	convertBetweenCurrencies,
	formatFxPair,
	formatMinor,
	formatShortDate,
	getBaseCurrency,
	getLatestFxRate,
	monthBounds,
	parseDecimalToMinor,
	parseRateToFraction,
	todayIso,
} from "./accounting.ts";
import type {
	AccountType,
	CategoryColor,
	CategoryKind,
	CategoryRecord,
	CurrencyKind,
	LedgerData,
	LedgerKind,
	TransactionRecord,
} from "./contract.ts";
import { CATEGORY_COLOR_HEX, CategoryTile, SvgIcon } from "./icons.tsx";
import styles from "./ledger-view.module.css";

export const LEDGER_READ = ["data"] as const;

type Screen = "overview" | "ledger" | "balances" | "currencies" | "categories";
type ChartMode = "networth" | "cashflow";
type LedgerKindFilter = "all" | "spend" | "income" | "transfer" | "adjustment";
type DateRangeFilter = "all" | "month" | "30d" | "90d" | "custom";
type QuickTab = "spend" | "income" | "transfer" | "balance";

interface ToastState {
	kind: "ok" | "err";
	text: string;
}

export function LedgerScreen({ held }: ThingViewProps<typeof LedgerKind, typeof LEDGER_READ>) {
	const data = held.data.data;
	const write = held.can.write;
	const action = useAction(held);

	const [screen, setScreen] = useState<Screen>("overview");
	const [chartMode, setChartMode] = useState<ChartMode>("networth");
	const [quickOpen, setQuickOpen] = useState<QuickTab | null>(null);
	const [addAccountOpen, setAddAccountOpen] = useState(false);
	const [addCurrencyOpen, setAddCurrencyOpen] = useState(false);
	const [addCategoryOpen, setAddCategoryOpen] = useState(false);
	const [toast, setToast] = useState<ToastState | null>(null);

	// Ledger filter state
	const [search, setSearch] = useState("");
	const [kindFilter, setKindFilter] = useState<LedgerKindFilter>("all");
	const [dateRange, setDateRange] = useState<DateRangeFilter>("month");
	const [customFrom, setCustomFrom] = useState(() => monthBounds(todayIso()).from);
	const [customTo, setCustomTo] = useState(() => todayIso());
	const [accountFilter, setAccountFilter] = useState<string>("");
	const [categoryFilter, setCategoryFilter] = useState<string>("");
	const [showVoided, setShowVoided] = useState(false);

	const today = todayIso();
	const baseCur = useMemo(() => getBaseCurrency(data), [data]);
	const bounds = useMemo(() => monthBounds(today), [today]);

	const netWorth = useMemo(() => computeNetWorth(data, today), [data, today]);
	const thisMonthCashflow = useMemo(() => computeCashflow(data, bounds.from, bounds.to), [data, bounds]);
	const monthlyAvg = useMemo(() => computeMonthlyAvg(data, today), [data, today]);
	const nwSeries = useMemo(() => computeNetWorthSeries(data, 30, today), [data, today]);
	const cfSeries = useMemo(() => computeDailyCashflowSeries(data, 30, today), [data, today]);
	const monthSpendByCat = useMemo(
		() => computeCategoryReport(data, "expense", bounds.from, bounds.to),
		[data, bounds],
	);

	const showToast = useCallback((kind: "ok" | "err", text: string) => {
		setToast({ kind, text });
	}, []);

	// Success toast leaves after 4s; error stays until dismissed (BloodMoney rule 7).
	useEffect(() => {
		if (!toast || toast.kind !== "ok") return;
		const t = setTimeout(() => setToast(null), 4000);
		return () => clearTimeout(t);
	}, [toast]);

	// Keyboard shortcuts: Cmd/Ctrl+N, Cmd/Ctrl+1..5, Esc
	useEffect(() => {
		const onKeyDown = (e: KeyboardEvent) => {
			const modalOpen = quickOpen !== null || addAccountOpen || addCurrencyOpen || addCategoryOpen;
			if (e.key === "Escape") {
				if (quickOpen !== null) {
					e.preventDefault();
					setQuickOpen(null);
				} else if (addAccountOpen) {
					e.preventDefault();
					setAddAccountOpen(false);
				} else if (addCurrencyOpen) {
					e.preventDefault();
					setAddCurrencyOpen(false);
				} else if (addCategoryOpen) {
					e.preventDefault();
					setAddCategoryOpen(false);
				} else if (toast) {
					setToast(null);
				}
				return;
			}
			if (modalOpen) return;
			if (!(e.metaKey || e.ctrlKey) || e.altKey || e.shiftKey) return;
			const k = e.key.toLowerCase();
			if (k === "n" && write) {
				e.preventDefault();
				setQuickOpen("spend");
			} else if (k === "1") {
				e.preventDefault();
				setScreen("overview");
			} else if (k === "2") {
				e.preventDefault();
				setScreen("ledger");
			} else if (k === "3") {
				e.preventDefault();
				setScreen("balances");
			} else if (k === "4") {
				e.preventDefault();
				setScreen("currencies");
			} else if (k === "5") {
				e.preventDefault();
				setScreen("categories");
			}
		};
		window.addEventListener("keydown", onKeyDown);
		return () => window.removeEventListener("keydown", onKeyDown);
	}, [quickOpen, addAccountOpen, addCurrencyOpen, addCategoryOpen, toast, write]);

	const openLedgerForAccount = (accountId: string) => {
		setAccountFilter(accountId);
		setCategoryFilter("");
		setKindFilter("all");
		setDateRange("all");
		setScreen("ledger");
	};

	const openLedgerForCategory = (categoryId: string) => {
		setCategoryFilter(categoryId);
		setAccountFilter("");
		setKindFilter("spend");
		setDateRange("month");
		setScreen("ledger");
	};

	const activeAccounts = useMemo(() => netWorth.accounts.filter((a) => !a.account.archived), [netWorth.accounts]);
	const activeTxCount = useMemo(
		() => data.transactions.filter((t) => !t.voided && t.kind !== "reversal").length,
		[data.transactions],
	);

	return (
		<div className={styles.host}>
			<div className={styles.shell} data-ledger-screen={screen}>
				{/* Sidebar */}
				<aside className={styles.sidebar}>
					{write && (
						<button
							type="button"
							className={styles.quickEntryBtn}
							data-ledger-quick-entry
							onClick={() => setQuickOpen("spend")}
						>
							<span className={styles.quickEntryLeft}>
								<SvgIcon name="plus" size={14} />
								<span>Quick entry</span>
							</span>
							<span className={styles.kbdHint}>⌘N</span>
						</button>
					)}

					<nav className={styles.navList} aria-label="Ledger navigation">
						{(
							[
								["overview", "Overview", "overview"],
								["ledger", "Ledger", "ledger"],
								["balances", "Balances", "balances"],
								["currencies", "Currencies", "currencies"],
								["categories", "Categories", "categories"],
							] as const
						).map(([id, label, icon]) => (
							<button
								key={id}
								type="button"
								data-ledger-nav={id}
								className={`${styles.navItem} ${screen === id ? styles.navItemActive : ""}`}
								onClick={() => setScreen(id)}
							>
								<SvgIcon name={icon} size={15} />
								<span>{label}</span>
							</button>
						))}
					</nav>

					<div className={styles.sidebarFoot}>
						<span className={styles.statusDotWrap}>
							<span className={styles.statusDot} />
							<span>
								Live · {baseCur.code} · {activeTxCount} entries
							</span>
						</span>
					</div>
				</aside>

				{/* Main Content */}
				<main className={styles.main} data-selectable>
					<div className={styles.pageInner}>
						{screen === "overview" && (
							<OverviewScreen
								data={data}
								baseCur={baseCur}
								netWorth={netWorth}
								activeAccounts={activeAccounts}
								thisMonthCashflow={thisMonthCashflow}
								monthlyAvg={monthlyAvg}
								nwSeries={nwSeries}
								cfSeries={cfSeries}
								monthSpendByCat={monthSpendByCat}
								chartMode={chartMode}
								onChartMode={setChartMode}
								canWrite={Boolean(write)}
								onNewEntry={() => setQuickOpen("spend")}
								onViewBalances={() => setScreen("balances")}
								onViewLedger={() => setScreen("ledger")}
								onSelectAccount={openLedgerForAccount}
								onSelectCategory={openLedgerForCategory}
							/>
						)}

						{screen === "ledger" && (
							<LedgerListScreen
								data={data}
								today={today}
								search={search}
								setSearch={setSearch}
								kindFilter={kindFilter}
								setKindFilter={setKindFilter}
								dateRange={dateRange}
								setDateRange={setDateRange}
								customFrom={customFrom}
								setCustomFrom={setCustomFrom}
								customTo={customTo}
								setCustomTo={setCustomTo}
								accountFilter={accountFilter}
								setAccountFilter={setAccountFilter}
								categoryFilter={categoryFilter}
								setCategoryFilter={setCategoryFilter}
								showVoided={showVoided}
								setShowVoided={setShowVoided}
								write={write}
								pending={action.pending}
								onNewEntry={() => setQuickOpen("spend")}
								onVoid={async (txId) => {
									if (!write) return;
									const res = await action.run((ctx) => write.voidTx({ txId, actor: "app" }, ctx));
									if (res.kind === "done") showToast("ok", "Transaction voided with an opposite entry.");
									else if (res.kind === "failed") showToast("err", res.error);
								}}
							/>
						)}

						{screen === "balances" && (
							<BalancesScreen
								data={data}
								today={today}
								netWorth={netWorth}
								write={write}
								action={action}
								onOpenAddAccount={() => setAddAccountOpen(true)}
								showToast={showToast}
							/>
						)}

						{screen === "currencies" && (
							<CurrenciesScreen
								data={data}
								write={write}
								action={action}
								onOpenAddCurrency={() => setAddCurrencyOpen(true)}
								showToast={showToast}
							/>
						)}

						{screen === "categories" && (
							<CategoriesScreen
								data={data}
								write={write}
								action={action}
								onOpenAddCategory={() => setAddCategoryOpen(true)}
								showToast={showToast}
							/>
						)}
					</div>
				</main>

				{/* Modals */}
				{quickOpen !== null && write && (
					<QuickEntryModal
						data={data}
						today={today}
						initialTab={quickOpen}
						write={write}
						action={action}
						onClose={() => setQuickOpen(null)}
						showToast={showToast}
					/>
				)}

				{addAccountOpen && write && (
					<AddAccountModal
						data={data}
						today={today}
						write={write}
						action={action}
						onClose={() => setAddAccountOpen(false)}
						showToast={showToast}
					/>
				)}

				{addCurrencyOpen && write && (
					<AddCurrencyModal
						write={write}
						action={action}
						onClose={() => setAddCurrencyOpen(false)}
						showToast={showToast}
					/>
				)}

				{addCategoryOpen && write && (
					<AddCategoryModal
						write={write}
						action={action}
						onClose={() => setAddCategoryOpen(false)}
						showToast={showToast}
					/>
				)}

				{/* Toast */}
				{toast && (
					<output
						className={`${styles.toast} ${toast.kind === "ok" ? styles.toastOk : styles.toastErr}`}
						data-error-line={toast.kind === "err" ? "" : undefined}
					>
						<span>{toast.text}</span>
						<button
							type="button"
							className={styles.filterChipClose}
							aria-label="Dismiss"
							onClick={() => setToast(null)}
						>
							<SvgIcon name="close" size={13} />
						</button>
					</output>
				)}
			</div>
		</div>
	);
}

// ============================================================================
// OVERVIEW SCREEN
// ============================================================================

function OverviewScreen({
	data,
	baseCur,
	netWorth,
	activeAccounts,
	thisMonthCashflow,
	monthlyAvg,
	nwSeries,
	cfSeries,
	monthSpendByCat,
	chartMode,
	onChartMode,
	canWrite,
	onNewEntry,
	onViewBalances,
	onViewLedger,
	onSelectAccount,
	onSelectCategory,
}: {
	data: LedgerData;
	baseCur: ReturnType<typeof getBaseCurrency>;
	netWorth: ReturnType<typeof computeNetWorth>;
	activeAccounts: ReturnType<typeof computeNetWorth>["accounts"];
	thisMonthCashflow: ReturnType<typeof computeCashflow>;
	monthlyAvg: ReturnType<typeof computeMonthlyAvg>;
	nwSeries: ReturnType<typeof computeNetWorthSeries>;
	cfSeries: ReturnType<typeof computeDailyCashflowSeries>;
	monthSpendByCat: ReturnType<typeof computeCategoryReport>;
	chartMode: ChartMode;
	onChartMode: (m: ChartMode) => void;
	canWrite: boolean;
	onNewEntry: () => void;
	onViewBalances: () => void;
	onViewLedger: () => void;
	onSelectAccount: (id: string) => void;
	onSelectCategory: (id: string) => void;
}) {
	const fmtBase = (minor: bigint, opts?: { showPlus?: boolean; compact?: boolean }) =>
		formatMinor(minor, baseCur.exponent, baseCur.symbol, baseCur.code, opts);

	const nwDelta = nwSeries.length >= 2 ? nwSeries[nwSeries.length - 1].netWorthMinor - nwSeries[0].netWorthMinor : 0n;

	const recentTxs = useMemo(() => {
		return data.transactions
			.filter((t) => !t.voided && t.kind !== "reversal" && t.kind !== "opening")
			.sort((a, b) => (b.date !== a.date ? b.date.localeCompare(a.date) : b.seq - a.seq))
			.slice(0, 6);
	}, [data.transactions]);

	const acctMap = useMemo(() => new Map(data.accounts.map((a) => [a.id, a])), [data.accounts]);
	const catMap = useMemo(() => new Map(data.categories.map((c) => [c.id, c])), [data.categories]);
	const curMap = useMemo(() => new Map(data.currencies.map((c) => [c.code, c])), [data.currencies]);

	const maxCatAmount = monthSpendByCat.rows[0]?.amountMinor ?? 1n;

	return (
		<>
			<div className={styles.pageHeader}>
				<h1 className={styles.pageTitle}>Overview</h1>
				<div className={styles.headerActions}>
					{canWrite && (
						<button type="button" className={`${styles.btn} ${styles.btnPrimary}`} onClick={onNewEntry}>
							<SvgIcon name="plus" size={14} />
							<span>New entry</span>
						</button>
					)}
				</div>
			</div>

			{/* 3 KPI cards */}
			<div className={styles.kpiGrid}>
				<div className={styles.kpiCard} data-ledger-networth>
					<span className={styles.kpiLabel}>Net worth</span>
					<span className={`${styles.kpiValue} ${styles.tabular} ${styles.selectable}`}>
						{fmtBase(netWorth.netWorthBaseMinor)}
					</span>
					<span className={`${styles.kpiSub} ${netWorth.liabilitiesBaseMinor > 0n ? styles.toneNegative : ""}`}>
						{netWorth.liabilitiesBaseMinor > 0n
							? `${fmtBase(netWorth.liabilitiesBaseMinor)} owed`
							: "Nothing owed"}
					</span>
				</div>

				<div className={styles.kpiCard} data-ledger-thismonth>
					<span className={styles.kpiLabel}>This month</span>
					<span
						className={`${styles.kpiValue} ${styles.tabular} ${styles.selectable} ${
							thisMonthCashflow.netMinor > 0n
								? styles.tonePositive
								: thisMonthCashflow.netMinor < 0n
									? styles.toneNegative
									: ""
						}`}
					>
						{fmtBase(thisMonthCashflow.netMinor, { showPlus: true })}
					</span>
					<span className={`${styles.kpiSub} ${styles.tabular}`}>
						{fmtBase(thisMonthCashflow.incomeMinor)} in · {fmtBase(thisMonthCashflow.expenseMinor)} out
					</span>
				</div>

				<div className={styles.kpiCard}>
					<span className={styles.kpiLabel}>Avg monthly spend</span>
					<span className={`${styles.kpiValue} ${styles.tabular} ${styles.selectable}`}>
						{fmtBase(monthlyAvg.avgMonthlyExpenseMinor)}
					</span>
					<span className={styles.kpiSub}>
						{monthlyAvg.partial
							? "This month so far"
							: `Over ${monthlyAvg.monthsCounted} full ${monthlyAvg.monthsCounted === 1 ? "month" : "months"}`}
					</span>
				</div>
			</div>

			{/* Chart + Top 5 Accounts */}
			<div className={styles.twoOneGrid}>
				<section className={`${styles.card} ${styles.cardPad}`}>
					<div className={styles.cardHeader}>
						<div className={styles.cardTitleRow}>
							<span className={styles.cardTitle}>Last 30 days</span>
							{chartMode === "networth" && (
								<span
									className={`${styles.tabular} ${
										nwDelta > 0n ? styles.tonePositive : nwDelta < 0n ? styles.toneNegative : styles.toneQuiet
									}`}
									style={{ fontSize: 12.5, fontWeight: 550 }}
								>
									{fmtBase(nwDelta, { showPlus: true })}
								</span>
							)}
						</div>
						<div className={styles.segmented}>
							<button
								type="button"
								className={`${styles.segBtn} ${chartMode === "networth" ? styles.segBtnActive : ""}`}
								onClick={() => onChartMode("networth")}
							>
								Net worth
							</button>
							<button
								type="button"
								className={`${styles.segBtn} ${chartMode === "cashflow" ? styles.segBtnActive : ""}`}
								onClick={() => onChartMode("cashflow")}
							>
								Cashflow
							</button>
						</div>
					</div>

					{chartMode === "networth" ? (
						<NetWorthChart points={nwSeries} baseCur={baseCur} />
					) : (
						<CashflowChart points={cfSeries} baseCur={baseCur} />
					)}
				</section>

				<section className={`${styles.card} ${styles.cardPad}`}>
					<div className={styles.cardHeader}>
						<span className={styles.cardTitle}>Accounts</span>
						<button type="button" className={styles.cardLink} onClick={onViewBalances}>
							<span>All {activeAccounts.length}</span>
							<SvgIcon name="chevron.right" size={13} />
						</button>
					</div>

					{activeAccounts.length === 0 ? (
						<div className={styles.emptyState}>No accounts yet.</div>
					) : (
						<div className={styles.rowList}>
							{activeAccounts.slice(0, 5).map((item) => {
								const isForeign = item.currency.code !== baseCur.code;
								const nativeText = formatMinor(
									item.balanceMinor,
									item.currency.exponent,
									item.currency.symbol,
									item.currency.code,
								);
								const baseText = fmtBase(item.baseBalanceMinor);
								return (
									<button
										type="button"
										key={item.account.id}
										className={styles.compactRow}
										onClick={() => onSelectAccount(item.account.id)}
									>
										<div className={styles.rowMain}>
											<span className={styles.rowTitleSingle}>{item.account.name}</span>
											<span className={`${styles.rowSubSingle} ${styles.tabular}`}>
												{isForeign ? nativeText : item.currency.code}
											</span>
										</div>
										<span
											className={`${styles.amount} ${styles.tabular} ${
												item.account.accountType === "liability" ? styles.toneNegative : styles.toneNeutral
											}`}
										>
											{item.fxMissing ? "No rate" : baseText}
										</span>
									</button>
								);
							})}
						</div>
					)}
				</section>
			</div>

			{/* Recent Activity + Spending this month */}
			<div className={styles.twoOneGrid}>
				<section className={`${styles.card} ${styles.cardPad}`}>
					<div className={styles.cardHeader}>
						<span className={styles.cardTitle}>Recent activity</span>
						<button type="button" className={styles.cardLink} onClick={onViewLedger}>
							<span>View ledger</span>
							<SvgIcon name="chevron.right" size={13} />
						</button>
					</div>

					{recentTxs.length === 0 ? (
						<div className={styles.emptyState}>No transactions recorded yet.</div>
					) : (
						<div className={styles.rowList}>
							{recentTxs.map((tx) => {
								const acct = acctMap.get(tx.accountId);
								const toAcct = acctMap.get(tx.toAccountId);
								const cat = catMap.get(tx.categoryId);
								const cur = curMap.get(tx.currency);
								const display = formatTxDisplay(tx, acct?.name ?? "", toAcct?.name ?? "", cat, cur);
								return (
									<button
										type="button"
										key={tx.id}
										className={styles.compactRow}
										style={{ padding: "9px 4px" }}
										onClick={onViewLedger}
									>
										<div style={{ display: "flex", alignItems: "center", gap: 11, minWidth: 0, flex: 1 }}>
											<CategoryTile icon={display.icon} color={display.color} size={32} />
											<div className={styles.rowMain}>
												<span className={styles.rowTitleSingle}>{display.title}</span>
												<span className={styles.rowSubSingle}>
													{formatShortDate(tx.date)} · {display.subtitle}
												</span>
											</div>
										</div>
										<span className={`${styles.amount} ${styles.tabular} ${display.toneClass}`}>
											{display.amountText}
										</span>
									</button>
								);
							})}
						</div>
					)}
				</section>

				<section className={`${styles.card} ${styles.cardPad}`}>
					<div className={styles.cardHeader}>
						<span className={styles.cardTitle}>Spending this month</span>
						<span className={`${styles.tabular} ${styles.toneQuiet}`} style={{ fontSize: 12.5 }}>
							{fmtBase(monthSpendByCat.totalMinor)}
						</span>
					</div>

					{monthSpendByCat.rows.length === 0 ? (
						<div className={styles.emptyState}>No spending recorded this month.</div>
					) : (
						<div className={styles.spendList}>
							{monthSpendByCat.rows.slice(0, 6).map((row) => {
								const pct =
									maxCatAmount > 0n
										? Math.max(2, Math.round((Number(row.amountMinor) / Number(maxCatAmount)) * 100))
										: 0;
								const barColor = CATEGORY_COLOR_HEX[row.category.color] ?? CATEGORY_COLOR_HEX.gray;
								return (
									<button
										type="button"
										key={row.category.id}
										className={styles.spendRow}
										onClick={() => onSelectCategory(row.category.id)}
									>
										<CategoryTile icon={row.category.icon} color={row.category.color} size={30} />
										<div className={styles.spendBody}>
											<div className={styles.spendTop}>
												<span className={styles.rowTitleSingle}>{row.category.name}</span>
												<span className={`${styles.amount} ${styles.tabular}`}>
													{fmtBase(row.amountMinor)}
												</span>
											</div>
											<div className={styles.barTrack}>
												<div
													className={styles.barFill}
													style={{ width: `${pct}%`, background: barColor }}
												/>
											</div>
										</div>
									</button>
								);
							})}
						</div>
					)}
				</section>
			</div>
		</>
	);
}

// ============================================================================
// CHARTS (Net Worth Area + Cashflow Bars)
// ============================================================================

function NetWorthChart({
	points,
	baseCur,
}: {
	points: ReturnType<typeof computeNetWorthSeries>;
	baseCur: ReturnType<typeof getBaseCurrency>;
}) {
	const [hoverIdx, setHoverIdx] = useState<number | null>(null);
	const W = 620;
	const H = 195;
	const padL = 56;
	const padR = 14;
	const padT = 14;
	const padB = 26;
	const plotW = W - padL - padR;
	const plotH = H - padT - padB;

	const values = points.map((p) => Number(p.netWorthMinor));
	const rawMin = Math.min(...values);
	const rawMax = Math.max(...values);
	const span = rawMax - rawMin || Math.max(Math.abs(rawMax) * 0.1, 100);
	const minV = rawMin - span * 0.18;
	const maxV = rawMax + span * 0.12;
	const range = maxV - minV || 1;

	const xOf = (i: number) => (points.length <= 1 ? padL + plotW : padL + (i / (points.length - 1)) * plotW);
	const yOf = (v: number) => padT + plotH - ((v - minV) / range) * plotH;

	const linePath = points
		.map((p, i) => `${i === 0 ? "M" : "L"}${xOf(i).toFixed(1)},${yOf(Number(p.netWorthMinor)).toFixed(1)}`)
		.join(" ");
	const areaPath = `${linePath} L${xOf(points.length - 1).toFixed(1)},${(padT + plotH).toFixed(1)} L${xOf(0).toFixed(1)},${(padT + plotH).toFixed(1)} Z`;

	const yTicks = [maxV, (maxV + minV) / 2, minV];
	const midIdx = Math.floor((points.length - 1) / 2);
	const xLabels =
		points.length <= 1
			? [{ i: 0, label: formatShortDate(points[0].date) }]
			: points.length === 2
				? [
						{ i: 0, label: formatShortDate(points[0].date) },
						{ i: 1, label: formatShortDate(points[1].date) },
					]
				: [
						{ i: 0, label: formatShortDate(points[0].date) },
						{ i: midIdx, label: formatShortDate(points[midIdx].date) },
						{ i: points.length - 1, label: formatShortDate(points[points.length - 1].date) },
					];

	const last = points[points.length - 1];
	const activeIdx = hoverIdx ?? null;
	const hovered = activeIdx !== null ? points[activeIdx] : null;

	return (
		<div className={styles.chartWrap}>
			{hovered && (
				<div className={`${styles.chartTooltip} ${styles.tabular}`}>
					<span style={{ color: "#9a9aa3" }}>{formatShortDate(hovered.date)}</span>
					<span style={{ color: "#f2f2f4", fontWeight: 600 }}>
						{formatMinor(hovered.netWorthMinor, baseCur.exponent, baseCur.symbol, baseCur.code)}
					</span>
				</div>
			)}
			<svg
				className={styles.chartSvg}
				viewBox={`0 0 ${W} ${H}`}
				preserveAspectRatio="none"
				onMouseLeave={() => setHoverIdx(null)}
				onMouseMove={(e) => {
					const rect = e.currentTarget.getBoundingClientRect();
					if (rect.width <= 0 || points.length === 0) return;
					const svgX = ((e.clientX - rect.left) / rect.width) * W;
					const rel = Math.max(0, Math.min(1, (svgX - padL) / plotW));
					const idx = points.length <= 1 ? 0 : Math.round(rel * (points.length - 1));
					setHoverIdx(idx);
				}}
			>
				<title>Net worth over the last 30 days</title>
				<defs>
					<linearGradient id="bm-nw-grad" x1="0" y1="0" x2="0" y2="1">
						<stop offset="0%" stopColor="#4cd964" stopOpacity="0.24" />
						<stop offset="100%" stopColor="#4cd964" stopOpacity="0.01" />
					</linearGradient>
				</defs>

				{/* Horizontal grid lines + Y labels */}
				{yTicks.map((val) => {
					const y = yOf(val);
					const label = formatMinor(BigInt(Math.round(val)), baseCur.exponent, baseCur.symbol, baseCur.code, {
						compact: true,
					});
					return (
						<g key={`nw-y-${val}`}>
							<line x1={padL} y1={y} x2={W - padR} y2={y} stroke="#242428" strokeWidth="1" />
							<text
								x={padL - 8}
								y={y + 4}
								textAnchor="end"
								fill="#7e7e88"
								fontSize="11"
								style={{ fontVariantNumeric: "tabular-nums" }}
							>
								{label}
							</text>
						</g>
					);
				})}

				{/* Area + Line */}
				<path d={areaPath} fill="url(#bm-nw-grad)" />
				<path
					d={linePath}
					fill="none"
					stroke="#4cd964"
					strokeWidth="2"
					strokeLinejoin="round"
					strokeLinecap="round"
				/>

				{/* Hover crosshair */}
				{activeIdx !== null && (
					<>
						<line
							x1={xOf(activeIdx)}
							y1={padT}
							x2={xOf(activeIdx)}
							y2={padT + plotH}
							stroke="rgba(255,255,255,0.18)"
							strokeDasharray="3 3"
							strokeWidth="1"
						/>
						<circle
							cx={xOf(activeIdx)}
							cy={yOf(Number(points[activeIdx].netWorthMinor))}
							r="4.5"
							fill="#1b1b1e"
							stroke="#4cd964"
							strokeWidth="2.2"
						/>
					</>
				)}

				{/* End glowing dot */}
				<circle
					cx={xOf(points.length - 1)}
					cy={yOf(Number(last.netWorthMinor))}
					r="4.5"
					fill="#1b1b1e"
					stroke="#4cd964"
					strokeWidth="2.2"
				/>

				{/* X labels */}
				{xLabels.map((lbl, idx) => (
					<text
						key={`nw-x-${lbl.i}-${lbl.label}`}
						x={xOf(lbl.i)}
						y={H - 5}
						textAnchor={idx === 0 ? "start" : idx === xLabels.length - 1 ? "end" : "middle"}
						fill="#7e7e88"
						fontSize="11"
					>
						{lbl.label}
					</text>
				))}
			</svg>
		</div>
	);
}

function CashflowChart({
	points,
	baseCur,
}: {
	points: ReturnType<typeof computeDailyCashflowSeries>;
	baseCur: ReturnType<typeof getBaseCurrency>;
}) {
	const [hoverIdx, setHoverIdx] = useState<number | null>(null);
	const W = 620;
	const H = 195;
	const padL = 56;
	const padR = 14;
	const padT = 14;
	const padB = 26;
	const plotW = W - padL - padR;
	const plotH = H - padT - padB;

	const maxVal = Math.max(100, ...points.flatMap((p) => [Number(p.incomeMinor), Number(p.expenseMinor)]));

	const groupW = plotW / Math.max(points.length, 1);
	const barW = Math.max(3, Math.min(12, groupW * 0.36));
	const yOf = (v: number) => padT + plotH - (v / maxVal) * plotH;
	const hovered = hoverIdx !== null ? points[hoverIdx] : null;

	return (
		<div className={styles.chartWrap}>
			{hovered && (
				<div className={`${styles.chartTooltip} ${styles.tabular}`}>
					<span style={{ color: "#9a9aa3" }}>{formatShortDate(hovered.date)}</span>
					<span style={{ color: "#4cd964" }}>
						+{formatMinor(hovered.incomeMinor, baseCur.exponent, baseCur.symbol, baseCur.code)}
					</span>
					<span style={{ color: "#f27873" }}>
						-{formatMinor(hovered.expenseMinor, baseCur.exponent, baseCur.symbol, baseCur.code)}
					</span>
				</div>
			)}
			<svg
				className={styles.chartSvg}
				viewBox={`0 0 ${W} ${H}`}
				onMouseLeave={() => setHoverIdx(null)}
				onMouseMove={(e) => {
					const rect = e.currentTarget.getBoundingClientRect();
					if (rect.width <= 0 || points.length === 0) return;
					const svgX = ((e.clientX - rect.left) / rect.width) * W;
					const idx = Math.max(0, Math.min(points.length - 1, Math.floor((svgX - padL) / groupW)));
					setHoverIdx(idx);
				}}
			>
				<title>Cashflow over the last 30 days</title>
				{[maxVal, maxVal / 2, 0].map((v) => {
					const y = yOf(v);
					return (
						<g key={`cf-y-${v}`}>
							<line x1={padL} y1={y} x2={W - padR} y2={y} stroke="#242428" strokeWidth="1" />
							<text x={padL - 8} y={y + 4} textAnchor="end" fill="#7e7e88" fontSize="11">
								{formatMinor(BigInt(Math.round(v)), baseCur.exponent, baseCur.symbol, baseCur.code, {
									compact: true,
								})}
							</text>
						</g>
					);
				})}

				{points.map((pt, i) => {
					const cx = padL + i * groupW + groupW / 2;
					const incH = (Number(pt.incomeMinor) / maxVal) * plotH;
					const expH = (Number(pt.expenseMinor) / maxVal) * plotH;
					return (
						<g key={pt.date}>
							{incH > 0 && (
								<rect
									x={cx - barW - 1}
									y={padT + plotH - incH}
									width={barW}
									height={Math.max(incH, 2)}
									rx="2"
									fill="#4cd964"
									opacity={hoverIdx === null || hoverIdx === i ? 0.9 : 0.45}
								/>
							)}
							{expH > 0 && (
								<rect
									x={cx + 1}
									y={padT + plotH - expH}
									width={barW}
									height={Math.max(expH, 2)}
									rx="2"
									fill="#f27873"
									opacity={hoverIdx === null || hoverIdx === i ? 0.9 : 0.45}
								/>
							)}
						</g>
					);
				})}

				{points.length > 0 && (
					<>
						<text x={padL} y={H - 5} textAnchor="start" fill="#7e7e88" fontSize="11">
							{formatShortDate(points[0].date)}
						</text>
						<text x={W - padR} y={H - 5} textAnchor="end" fill="#7e7e88" fontSize="11">
							{formatShortDate(points[points.length - 1].date)}
						</text>
					</>
				)}
			</svg>
		</div>
	);
}

// ============================================================================
// LEDGER LIST SCREEN
// ============================================================================

function LedgerListScreen({
	data,
	today,
	search,
	setSearch,
	kindFilter,
	setKindFilter,
	dateRange,
	setDateRange,
	customFrom,
	setCustomFrom,
	customTo,
	setCustomTo,
	accountFilter,
	setAccountFilter,
	categoryFilter,
	setCategoryFilter,
	showVoided,
	setShowVoided,
	write,
	pending,
	onNewEntry,
	onVoid,
}: {
	data: LedgerData;
	today: string;
	search: string;
	setSearch: (v: string) => void;
	kindFilter: LedgerKindFilter;
	setKindFilter: (v: LedgerKindFilter) => void;
	dateRange: DateRangeFilter;
	setDateRange: (v: DateRangeFilter) => void;
	customFrom: string;
	setCustomFrom: (v: string) => void;
	customTo: string;
	setCustomTo: (v: string) => void;
	accountFilter: string;
	setAccountFilter: (v: string) => void;
	categoryFilter: string;
	setCategoryFilter: (v: string) => void;
	showVoided: boolean;
	setShowVoided: (v: boolean) => void;
	write: ThingViewProps<typeof LedgerKind, typeof LEDGER_READ>["held"]["can"]["write"];
	pending: boolean;
	onNewEntry: () => void;
	onVoid: (txId: string) => Promise<void>;
}) {
	const [pendingVoidId, setPendingVoidId] = useState<string | null>(null);

	const acctMap = useMemo(() => new Map(data.accounts.map((a) => [a.id, a])), [data.accounts]);
	const catMap = useMemo(() => new Map(data.categories.map((c) => [c.id, c])), [data.categories]);
	const curMap = useMemo(() => new Map(data.currencies.map((c) => [c.code, c])), [data.currencies]);

	const rangeBounds = useMemo(() => {
		if (dateRange === "month") return monthBounds(today);
		if (dateRange === "30d") return { from: addDaysIso(today, -29), to: today };
		if (dateRange === "90d") return { from: addDaysIso(today, -89), to: today };
		if (dateRange === "custom") return { from: customFrom, to: customTo };
		return null;
	}, [dateRange, today, customFrom, customTo]);

	const filtered = useMemo(() => {
		const q = search.trim().toLowerCase();
		return data.transactions
			.filter((tx) => {
				if (!showVoided && (tx.voided || tx.kind === "reversal")) return false;
				if (kindFilter !== "all") {
					if (kindFilter === "adjustment") {
						if (tx.kind !== "adjustment" && tx.kind !== "opening") return false;
					} else if (tx.kind !== kindFilter) {
						return false;
					}
				}
				if (rangeBounds) {
					if (rangeBounds.from && tx.date < rangeBounds.from) return false;
					if (rangeBounds.to && tx.date > rangeBounds.to) return false;
				}
				if (accountFilter && tx.accountId !== accountFilter && tx.toAccountId !== accountFilter) return false;
				if (categoryFilter && tx.categoryId !== categoryFilter) return false;
				if (q) {
					const aName = acctMap.get(tx.accountId)?.name ?? "";
					const toName = acctMap.get(tx.toAccountId)?.name ?? "";
					const cName = catMap.get(tx.categoryId)?.name ?? "";
					const hay = `${tx.payee} ${tx.note} ${aName} ${toName} ${cName}`.toLowerCase();
					if (!hay.includes(q)) return false;
				}
				return true;
			})
			.sort((a, b) => (b.date !== a.date ? b.date.localeCompare(a.date) : b.seq - a.seq));
	}, [data.transactions, showVoided, kindFilter, rangeBounds, accountFilter, categoryFilter, search, acctMap, catMap]);

	const hasFilters =
		search.trim().length > 0 ||
		kindFilter !== "all" ||
		dateRange !== "month" ||
		accountFilter !== "" ||
		categoryFilter !== "" ||
		showVoided;

	const clearFilters = () => {
		setSearch("");
		setKindFilter("all");
		setDateRange("month");
		setAccountFilter("");
		setCategoryFilter("");
		setShowVoided(false);
	};

	return (
		<>
			<div className={styles.pageHeader}>
				<h1 className={styles.pageTitle}>Ledger</h1>
				<div className={styles.headerActions}>
					{hasFilters && (
						<button type="button" className={`${styles.btn} ${styles.btnGhost}`} onClick={clearFilters}>
							Clear filters
						</button>
					)}
					{write && (
						<button type="button" className={`${styles.btn} ${styles.btnPrimary}`} onClick={onNewEntry}>
							<SvgIcon name="plus" size={14} />
							<span>New entry</span>
						</button>
					)}
				</div>
			</div>

			{/* Search + Kind filter */}
			<div className={styles.filterBar}>
				<div className={styles.searchWrap}>
					<span className={styles.searchIcon}>
						<SvgIcon name="search" size={14} />
					</span>
					<input
						type="text"
						className={`${styles.input} ${styles.searchInput}`}
						placeholder="Search payee, note, category, account..."
						value={search}
						onChange={(e) => setSearch(e.target.value)}
					/>
				</div>

				<div className={styles.segmented}>
					{(
						[
							["all", "All"],
							["spend", "Spend"],
							["income", "Income"],
							["transfer", "Transfer"],
							["adjustment", "Adjust"],
						] as const
					).map(([val, label]) => (
						<button
							key={val}
							type="button"
							className={`${styles.segBtn} ${kindFilter === val ? styles.segBtnActive : ""}`}
							onClick={() => setKindFilter(val)}
						>
							{label}
						</button>
					))}
				</div>
			</div>

			{/* Date range + active filter chips + count */}
			<div className={styles.filterBar} style={{ justifyContent: "space-between" }}>
				<div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
					<div className={styles.segmented}>
						{(
							[
								["all", "All"],
								["month", "Month"],
								["30d", "30d"],
								["90d", "90d"],
								["custom", "Custom"],
							] as const
						).map(([val, label]) => (
							<button
								key={val}
								type="button"
								className={`${styles.segBtn} ${dateRange === val ? styles.segBtnActive : ""}`}
								onClick={() => setDateRange(val)}
							>
								{label}
							</button>
						))}
					</div>

					{dateRange === "custom" && (
						<div style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
							<input
								type="date"
								className={styles.input}
								style={{ width: 138, height: 30 }}
								value={customFrom}
								onChange={(e) => setCustomFrom(e.target.value)}
							/>
							<span className={styles.toneQuiet}>–</span>
							<input
								type="date"
								className={styles.input}
								style={{ width: 138, height: 30 }}
								value={customTo}
								onChange={(e) => setCustomTo(e.target.value)}
							/>
						</div>
					)}

					{accountFilter && (
						<span className={styles.filterChip}>
							<span>Account: {acctMap.get(accountFilter)?.name ?? accountFilter}</span>
							<button type="button" className={styles.filterChipClose} onClick={() => setAccountFilter("")}>
								<SvgIcon name="close" size={12} />
							</button>
						</span>
					)}

					{categoryFilter && (
						<span className={styles.filterChip}>
							<span>Category: {catMap.get(categoryFilter)?.name ?? categoryFilter}</span>
							<button type="button" className={styles.filterChipClose} onClick={() => setCategoryFilter("")}>
								<SvgIcon name="close" size={12} />
							</button>
						</span>
					)}

					<label
						style={{
							display: "inline-flex",
							alignItems: "center",
							gap: 6,
							color: "#7e7e88",
							fontSize: 12,
							cursor: "pointer",
						}}
					>
						<input type="checkbox" checked={showVoided} onChange={(e) => setShowVoided(e.target.checked)} />
						<span>Show voided</span>
					</label>
				</div>

				<span className={`${styles.sectionRight} ${styles.tabular}`}>
					{filtered.length} {filtered.length === 1 ? "entry" : "entries"}
					{rangeBounds ? ` · ${formatShortDate(rangeBounds.from)} – ${formatShortDate(rangeBounds.to)}` : ""}
				</span>
			</div>

			{/* Entries card */}
			<div className={styles.card}>
				{filtered.length === 0 ? (
					<div className={styles.emptyState}>No transactions match the current filters.</div>
				) : (
					<div className={styles.rowList}>
						{filtered.map((tx) => {
							const acct = acctMap.get(tx.accountId);
							const toAcct = acctMap.get(tx.toAccountId);
							const cat = catMap.get(tx.categoryId);
							const cur = curMap.get(tx.currency);
							const toCur = curMap.get(tx.toCurrency);
							const display = formatTxDisplay(tx, acct?.name ?? "", toAcct?.name ?? "", cat, cur, toCur);
							const isAskingVoid = pendingVoidId === tx.id;
							const canVoidThis = Boolean(write) && !tx.voided && tx.kind !== "reversal";

							return (
								<div
									key={tx.id}
									className={`${styles.row} ${tx.voided || tx.kind === "reversal" ? styles.voidedRow : ""}`}
								>
									<CategoryTile icon={display.icon} color={display.color} size={32} />

									<div className={`${styles.rowMain} ${styles.selectable}`}>
										<div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
											<span className={styles.rowTitle}>{display.title}</span>
											{tx.voided && <span className={styles.badge}>Voided</span>}
											{tx.kind === "reversal" && <span className={styles.badge}>Reversal</span>}
											{tx.reconciled && <span className={styles.badge}>Reconciled</span>}
										</div>
										<span className={styles.rowSub}>
											{display.subtitle}
											{tx.note ? ` · ${tx.note}` : ""}
										</span>
									</div>

									<span className={`${styles.rowDate} ${styles.tabular}`}>{tx.date}</span>

									<div className={`${styles.rowRight} ${styles.selectable}`}>
										<span className={`${styles.amount} ${styles.tabular} ${display.toneClass}`}>
											{display.amountText}
										</span>
										{display.secondaryAmount && (
											<span className={`${styles.rowSub} ${styles.tabular}`}>{display.secondaryAmount}</span>
										)}
									</div>

									{canVoidThis &&
										(isAskingVoid ? (
											<div style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
												<button
													type="button"
													className={`${styles.btn} ${styles.btnPrimary}`}
													disabled={pending}
													onClick={async () => {
														await onVoid(tx.id);
														setPendingVoidId(null);
													}}
												>
													Void entry
												</button>
												<button
													type="button"
													className={`${styles.btn} ${styles.btnGhost}`}
													onClick={() => setPendingVoidId(null)}
												>
													Keep
												</button>
											</div>
										) : (
											<button
												type="button"
												className={`${styles.btn} ${styles.btnGhost}`}
												onClick={() => setPendingVoidId(tx.id)}
											>
												Void
											</button>
										))}
								</div>
							);
						})}
					</div>
				)}
			</div>
		</>
	);
}

// ============================================================================
// BALANCES SCREEN
// ============================================================================

function BalancesScreen({
	data,
	today,
	netWorth,
	write,
	action,
	onOpenAddAccount,
	showToast,
}: {
	data: LedgerData;
	today: string;
	netWorth: ReturnType<typeof computeNetWorth>;
	write: ThingViewProps<typeof LedgerKind, typeof LEDGER_READ>["held"]["can"]["write"];
	action: ReturnType<typeof useAction>;
	onOpenAddAccount: () => void;
	showToast: (kind: "ok" | "err", text: string) => void;
}) {
	const activeAccounts = useMemo(() => netWorth.accounts.filter((a) => !a.account.archived), [netWorth.accounts]);
	const archivedAccounts = useMemo(() => netWorth.accounts.filter((a) => a.account.archived), [netWorth.accounts]);

	const [selectedAcctId, setSelectedAcctId] = useState<string>(() => activeAccounts[0]?.account.id ?? "");
	const [asOfDate, setAsOfDate] = useState(today);
	const [targetInput, setTargetInput] = useState("");
	const [noteInput, setNoteInput] = useState("");
	const [formResult, setFormResult] = useState<{ ok: boolean; text: string } | null>(null);
	const [showArchived, setShowArchived] = useState(false);

	// Inline rename state
	const [renamingId, setRenamingId] = useState<string | null>(null);
	const [renameValue, setRenameValue] = useState("");

	const chosen =
		netWorth.accounts.find((a) => a.account.id === selectedAcctId) ?? activeAccounts[0] ?? netWorth.accounts[0];

	const baseCur = netWorth.baseCurrency;
	const nwText = formatMinor(netWorth.netWorthBaseMinor, baseCur.exponent, baseCur.symbol, baseCur.code);

	const handleSetBalance = async () => {
		if (!write || !chosen) return;
		setFormResult(null);
		const res = await action.run((ctx) =>
			write.setBalance(
				{
					accountId: chosen.account.id,
					target: targetInput,
					date: asOfDate,
					note: noteInput,
					actor: "app",
				},
				ctx,
			),
		);
		if (res.kind === "done") {
			const delta = BigInt(res.value.deltaMinor);
			const formattedDelta = formatMinor(delta, res.value.exponent, res.value.symbol, res.value.currency, {
				showPlus: true,
			});
			const msg =
				delta === 0n
					? `Balance confirmed for ${chosen.account.name}. No adjustment needed.`
					: `Balance updated for ${chosen.account.name} (${formattedDelta} equity adjustment).`;
			setFormResult({ ok: true, text: msg });
			setTargetInput("");
			setNoteInput("");
			showToast("ok", msg);
		} else if (res.kind === "failed") {
			setFormResult({ ok: false, text: res.error });
		}
	};

	const handleReconcile = async () => {
		if (!write || !chosen) return;
		setFormResult(null);
		const res = await action.run((ctx) =>
			write.reconcileBalance(
				{
					accountId: chosen.account.id,
					target: targetInput,
					date: asOfDate,
				},
				ctx,
			),
		);
		if (res.kind === "done") {
			const r = res.value;
			if (r.matched) {
				const msg = `Reconciled ${chosen.account.name} as of ${asOfDate} (${r.reconciledCount} ${r.reconciledCount === 1 ? "entry" : "entries"} marked reconciled).`;
				setFormResult({ ok: true, text: msg });
				setTargetInput("");
				showToast("ok", msg);
			} else {
				const bookStr = formatMinor(BigInt(r.bookMinor), r.exponent, r.symbol, r.currency);
				const tgtStr = formatMinor(BigInt(r.targetMinor), r.exponent, r.symbol, r.currency);
				const diffStr = formatMinor(BigInt(r.diffMinor), r.exponent, r.symbol, r.currency, { showPlus: true });
				setFormResult({
					ok: false,
					text: `Mismatch: ledger shows ${bookStr}, statement is ${tgtStr} (difference ${diffStr}). Nothing changed.`,
				});
			}
		} else if (res.kind === "failed") {
			setFormResult({ ok: false, text: res.error });
		}
	};

	const listToShow = showArchived ? netWorth.accounts : activeAccounts;

	return (
		<>
			<div className={styles.pageHeader}>
				<h1 className={styles.pageTitle}>Balances</h1>
				<div className={styles.headerActions}>
					{write && (
						<button type="button" className={`${styles.btn} ${styles.btnSubtle}`} onClick={onOpenAddAccount}>
							<SvgIcon name="plus" size={14} />
							<span>Add account</span>
						</button>
					)}
				</div>
			</div>

			{chosen && write && (
				<>
					<div className={styles.sectionNote}>
						<span className={styles.sectionLabel}>Update a balance</span>
						<span className={styles.sectionRight}>Corrections never count as spending</span>
					</div>

					<section
						className={`${styles.card} ${styles.cardPad}`}
						style={{ display: "flex", flexDirection: "column", gap: 12 }}
					>
						<div className={styles.fieldRow}>
							<label className={styles.field}>
								<span className={styles.fieldLabel}>Account</span>
								<select
									className={styles.select}
									value={chosen.account.id}
									onChange={(e) => {
										setSelectedAcctId(e.target.value);
										setFormResult(null);
									}}
								>
									{data.accounts
										.filter((a) => !a.archived)
										.map((a) => {
											const v = netWorth.accounts.find((x) => x.account.id === a.id);
											const balText = v
												? formatMinor(
														v.balanceMinor,
														v.currency.exponent,
														v.currency.symbol,
														v.currency.code,
													)
												: "";
											return (
												<option key={a.id} value={a.id}>
													{a.name} · {balText}
												</option>
											);
										})}
								</select>
							</label>

							<label className={styles.field} style={{ flex: "0 0 150px" }}>
								<span className={styles.fieldLabel}>As of</span>
								<input
									type="date"
									className={styles.input}
									value={asOfDate}
									onChange={(e) => setAsOfDate(e.target.value)}
								/>
							</label>
						</div>

						<div className={styles.fieldRow}>
							<label className={styles.field}>
								<span className={styles.fieldLabel}>
									{chosen.account.accountType === "liability"
										? `Amount owed (${chosen.account.currency})`
										: `Actual balance (${chosen.account.currency})`}
								</span>
								<input
									type="text"
									className={`${styles.input} ${styles.tabular}`}
									placeholder="e.g. 5120.40"
									value={targetInput}
									onChange={(e) => setTargetInput(e.target.value)}
									onKeyDown={(e) => e.key === "Enter" && handleSetBalance()}
								/>
							</label>

							<label className={styles.field}>
								<span className={styles.fieldLabel}>Note (optional)</span>
								<input
									type="text"
									className={styles.input}
									placeholder="Bank app, statement..."
									value={noteInput}
									onChange={(e) => setNoteInput(e.target.value)}
									onKeyDown={(e) => e.key === "Enter" && handleSetBalance()}
								/>
							</label>
						</div>

						{formResult && (
							<div className={formResult.ok ? styles.okBox : styles.errorBox}>{formResult.text}</div>
						)}

						<div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
							<button
								type="button"
								className={`${styles.btn} ${styles.btnPrimary}`}
								disabled={action.pending || !targetInput.trim()}
								onClick={handleSetBalance}
							>
								Set balance
							</button>
							<button
								type="button"
								className={`${styles.btn} ${styles.btnSubtle}`}
								disabled={action.pending || !targetInput.trim()}
								onClick={handleReconcile}
							>
								Reconcile
							</button>
							<span className={styles.hintText}>Set corrects the ledger. Reconcile only compares the two.</span>
						</div>
					</section>
				</>
			)}

			<div className={styles.sectionNote}>
				<div style={{ display: "inline-flex", alignItems: "center", gap: 10 }}>
					<span className={styles.sectionLabel}>All accounts</span>
					{archivedAccounts.length > 0 && (
						<label
							style={{
								display: "inline-flex",
								alignItems: "center",
								gap: 5,
								fontSize: 11.5,
								color: "#7e7e88",
								cursor: "pointer",
							}}
						>
							<input
								type="checkbox"
								checked={showArchived}
								onChange={(e) => setShowArchived(e.target.checked)}
							/>
							<span>Show archived ({archivedAccounts.length})</span>
						</label>
					)}
				</div>
				<span className={`${styles.sectionRight} ${styles.tabular}`}>{nwText} net worth</span>
			</div>

			<div className={styles.card}>
				{listToShow.length === 0 ? (
					<div className={styles.emptyState}>
						No accounts yet. Add a bank account, card, wallet, or cash to start.
					</div>
				) : (
					<div className={styles.rowList}>
						{listToShow.map((item) => {
							const isLiability = item.account.accountType === "liability";
							const isForeign = item.currency.code !== baseCur.code;
							const nativeText = formatMinor(
								item.balanceMinor,
								item.currency.exponent,
								item.currency.symbol,
								item.currency.code,
							);
							const baseText = formatMinor(
								item.baseBalanceMinor,
								baseCur.exponent,
								baseCur.symbol,
								baseCur.code,
							);
							const isRenaming = renamingId === item.account.id;
							const iconName = isLiability ? "card" : item.currency.kind === "crypto" ? "wallet" : "balances";

							return (
								<div key={item.account.id} className={`${styles.row} ${styles.rowClickable}`}>
									{isRenaming ? (
										<>
											<SvgIcon name={iconName} size={15} color="#6e6e78" />
											<div className={styles.rowMain}>
												<div style={{ display: "flex", alignItems: "center", gap: 6 }}>
													<input
														type="text"
														className={styles.input}
														style={{ height: 28, maxWidth: 240 }}
														value={renameValue}
														onChange={(e) => setRenameValue(e.target.value)}
														onKeyDown={async (e) => {
															if (e.key === "Escape") setRenamingId(null);
															if (e.key === "Enter" && write) {
																const r = await action.run((ctx) =>
																	write.renameAccount(
																		{ accountId: item.account.id, name: renameValue },
																		ctx,
																	),
																);
																if (r.kind === "done") {
																	setRenamingId(null);
																	showToast("ok", `Renamed account to "${r.value.account.name}".`);
																} else if (r.kind === "failed") {
																	showToast("err", r.error);
																}
															}
														}}
													/>
													<button
														type="button"
														className={`${styles.btn} ${styles.btnPrimary}`}
														style={{ height: 28 }}
														disabled={action.pending}
														onClick={async () => {
															if (!write) return;
															const r = await action.run((ctx) =>
																write.renameAccount(
																	{ accountId: item.account.id, name: renameValue },
																	ctx,
																),
															);
															if (r.kind === "done") {
																setRenamingId(null);
																showToast("ok", `Renamed account to "${r.value.account.name}".`);
															} else if (r.kind === "failed") {
																showToast("err", r.error);
															}
														}}
													>
														Save
													</button>
													<button
														type="button"
														className={`${styles.btn} ${styles.btnGhost}`}
														style={{ height: 28 }}
														onClick={() => setRenamingId(null)}
													>
														Cancel
													</button>
												</div>
											</div>
										</>
									) : (
										<button
											type="button"
											className={styles.rowSelectBtn}
											onClick={() => setSelectedAcctId(item.account.id)}
										>
											<SvgIcon name={iconName} size={15} color="#6e6e78" />
											<div className={styles.rowMain}>
												<div style={{ display: "flex", alignItems: "center", gap: 6 }}>
													<span className={styles.rowTitle}>{item.account.name}</span>
													{isLiability && <span className={styles.badge}>Liability</span>}
													{item.account.archived && <span className={styles.badge}>Archived</span>}
												</div>
												<span className={styles.rowSub}>
													{item.account.currency}
													{item.account.institution ? ` · ${item.account.institution}` : ""}
													{" · "}
													{item.account.lastReconciledAt
														? `Reconciled ${item.account.lastReconciledAt}`
														: "Not reconciled"}
												</span>
											</div>
										</button>
									)}

									<div className={`${styles.rowRight} ${styles.selectable}`}>
										<span
											className={`${styles.amount} ${styles.tabular} ${
												isLiability ? styles.toneNegative : styles.toneNeutral
											}`}
										>
											{nativeText}
										</span>
										{isForeign && (
											<span className={`${styles.rowSub} ${styles.tabular}`}>
												{item.fxMissing ? "No FX rate" : baseText}
											</span>
										)}
									</div>

									{write && !isRenaming && (
										<div style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
											<button
												type="button"
												className={`${styles.btn} ${styles.btnGhost}`}
												onClick={() => {
													setRenamingId(item.account.id);
													setRenameValue(item.account.name);
												}}
											>
												Rename
											</button>
											<button
												type="button"
												className={`${styles.btn} ${styles.btnGhost}`}
												onClick={async () => {
													const nextArchived = !item.account.archived;
													const r = await action.run((ctx) =>
														write.setAccountArchived(
															{ accountId: item.account.id, archived: nextArchived },
															ctx,
														),
													);
													if (r.kind === "done") {
														showToast(
															"ok",
															nextArchived
																? `Archived "${item.account.name}".`
																: `Restored "${item.account.name}".`,
														);
													} else if (r.kind === "failed") {
														showToast("err", r.error);
													}
												}}
											>
												{item.account.archived ? "Restore" : "Archive"}
											</button>
										</div>
									)}
								</div>
							);
						})}
					</div>
				)}
			</div>
		</>
	);
}

// ============================================================================
// CURRENCIES SCREEN
// ============================================================================

function CurrenciesScreen({
	data,
	write,
	action,
	onOpenAddCurrency,
	showToast,
}: {
	data: LedgerData;
	write: ThingViewProps<typeof LedgerKind, typeof LEDGER_READ>["held"]["can"]["write"];
	action: ReturnType<typeof useAction>;
	onOpenAddCurrency: () => void;
	showToast: (kind: "ok" | "err", text: string) => void;
}) {
	const base = data.baseCurrency;
	const usedCodes = useMemo(() => new Set(data.accounts.map((a) => a.currency)), [data.accounts]);

	const [editingCode, setEditingCode] = useState<string | null>(null);
	const [rateInput, setRateInput] = useState("");
	const [inverted, setInverted] = useState(false);
	const [editError, setEditError] = useState<string | null>(null);
	const [pendingRemove, setPendingRemove] = useState<string | null>(null);
	const [refreshing, setRefreshing] = useState(false);

	const refreshRates = async () => {
		if (!write) return;
		setRefreshing(true);
		try {
			const res = await action.run((ctx) => write.refreshFxRates({}, ctx));
			if (res.kind === "failed") {
				showToast("err", res.error);
			} else if (res.kind === "done") {
				const { updated, missing } = res.value;
				if (missing.length === 0) {
					showToast("ok", `Updated ${updated.length} exchange ${updated.length === 1 ? "rate" : "rates"}.`);
				} else {
					const kept = `No new rate for ${missing.join(", ")}; kept the previous one.`;
					showToast("err", updated.length > 0 ? `Updated ${updated.join(", ")}. ${kept}` : kept);
				}
			}
		} finally {
			setRefreshing(false);
		}
	};

	const startEdit = (code: string) => {
		const fx = getLatestFxRate(data, code);
		setEditingCode(code);
		setEditError(null);
		if (fx) {
			const num = BigInt(fx.rateNum);
			const den = BigInt(fx.rateDen);
			const ratio = Number(num) / Number(den);
			if (ratio < 1) {
				setInverted(true);
				setRateInput((Number(den) / Number(num)).toFixed(4).replace(/\.?0+$/, ""));
			} else {
				setInverted(false);
				setRateInput(ratio.toFixed(4).replace(/\.?0+$/, ""));
			}
		} else {
			setInverted(false);
			setRateInput("");
		}
	};

	const saveEdit = async (code: string) => {
		if (!write) return;
		setEditError(null);
		try {
			const { num, den } = parseRateToFraction(rateInput);
			// If inverted (`1 BASE = rate CODE`), actual rate (`1 CODE = ? BASE`) is `den / num`.
			const actualRate = inverted ? `${den.toString()}/${num.toString()}` : `${num.toString()}/${den.toString()}`;
			const res = await action.run((ctx) => write.setFxRate({ code, rate: actualRate, source: "app" }, ctx));
			if (res.kind === "done") {
				setEditingCode(null);
				showToast("ok", `Updated ${code} exchange rate.`);
			} else if (res.kind === "failed") {
				setEditError(res.error);
			}
		} catch (err) {
			setEditError(err instanceof Error ? err.message : String(err));
		}
	};

	const foreignCurrencies = data.currencies.filter((c) => c.code !== base);

	return (
		<>
			<div className={styles.pageHeader}>
				<h1 className={styles.pageTitle}>Currencies</h1>
				<div className={styles.headerActions}>
					{write && data.currencies.some((c) => c.code !== base) && (
						<button
							type="button"
							className={`${styles.btn} ${styles.btnSubtle}`}
							disabled={action.pending}
							onClick={refreshRates}
						>
							<SvgIcon name="refresh" size={14} />
							<span>{refreshing ? "Refreshing…" : "Refresh rates"}</span>
						</button>
					)}
					{write && (
						<button type="button" className={`${styles.btn} ${styles.btnSubtle}`} onClick={onOpenAddCurrency}>
							<SvgIcon name="plus" size={14} />
							<span>Add currency</span>
						</button>
					)}
				</div>
			</div>

			<div className={styles.sectionNote}>
				<span className={styles.sectionLabel}>Reporting currency</span>
			</div>
			<div className={styles.card}>
				<div className={styles.row}>
					<SvgIcon name="currencies" size={16} color="#6e6e78" />
					<div className={styles.rowMain}>
						<span className={styles.rowTitle}>{base}</span>
						<span className={styles.rowSub}>Net worth and reports convert every account into {base}.</span>
					</div>
				</div>
			</div>

			<div className={styles.sectionNote}>
				<span className={styles.sectionLabel}>Exchange rates</span>
				<span className={styles.sectionRight}>Net worth follows a new rate at once</span>
			</div>
			<div className={styles.card}>
				{foreignCurrencies.length === 0 ? (
					<div className={styles.emptyState}>No additional currencies added yet.</div>
				) : (
					<div className={styles.rowList}>
						{foreignCurrencies.map((cur) => {
							const fx = getLatestFxRate(data, cur.code);
							const isEditing = editingCode === cur.code;
							const isRemoving = pendingRemove === cur.code;
							const isUsed = usedCodes.has(cur.code);
							const rateText = fx
								? formatFxPair(cur.code, base, BigInt(fx.rateNum), BigInt(fx.rateDen))
								: "No rate set";
							const meta = fx
								? fx.source === "seed"
									? `${cur.symbol} · Starting rate, not updated yet`
									: `${cur.symbol} · ${fx.source === "app" ? "Edited in app" : fx.source === "agent" ? "Updated by agent" : fx.source === "auto" ? "Market rate" : "Manual"} · ${fx.asOf}`
								: `${cur.symbol} · Set a rate to include in net worth`;

							return (
								<div
									key={cur.code}
									className={styles.row}
									style={{ flexDirection: "column", alignItems: "stretch", gap: 10 }}
								>
									<div style={{ display: "flex", alignItems: "center", gap: 12 }}>
										<SvgIcon
											name={cur.kind === "crypto" ? "wallet" : "currencies"}
											size={15}
											color="#6e6e78"
										/>
										<div className={styles.rowMain}>
											<span className={styles.rowTitle}>
												{cur.code} · {cur.name}
											</span>
											<span className={styles.rowSub}>{meta}</span>
										</div>

										<span className={`${styles.amount} ${styles.tabular} ${styles.selectable}`}>
											{rateText}
										</span>

										{write &&
											(isRemoving ? (
												<div style={{ display: "inline-flex", gap: 6 }}>
													<button
														type="button"
														className={`${styles.btn} ${styles.btnPrimary}`}
														disabled={action.pending}
														onClick={async () => {
															const r = await action.run((ctx) =>
																write.removeCurrency({ code: cur.code }, ctx),
															);
															if (r.kind === "done") {
																setPendingRemove(null);
																showToast("ok", `Removed ${cur.code}.`);
															} else if (r.kind === "failed") {
																showToast("err", r.error);
															}
														}}
													>
														Remove {cur.code}
													</button>
													<button
														type="button"
														className={`${styles.btn} ${styles.btnGhost}`}
														onClick={() => setPendingRemove(null)}
													>
														Keep
													</button>
												</div>
											) : !isEditing ? (
												<div style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
													<button
														type="button"
														className={`${styles.btn} ${styles.btnSubtle}`}
														onClick={() => startEdit(cur.code)}
													>
														Edit
													</button>
													{!isUsed ? (
														<button
															type="button"
															className={styles.iconBtn}
															aria-label={`Remove ${cur.code}`}
															title={`Remove ${cur.code}`}
															onClick={() => setPendingRemove(cur.code)}
														>
															<SvgIcon name="trash" size={14} />
														</button>
													) : (
														<span style={{ width: 30 }} />
													)}
												</div>
											) : null)}
									</div>

									{isEditing && (
										<div style={{ paddingLeft: 27, display: "flex", flexDirection: "column", gap: 8 }}>
											<div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
												<span className={styles.toneQuiet}>1 {inverted ? base : cur.code} =</span>
												<input
													type="text"
													className={`${styles.input} ${styles.tabular}`}
													style={{ width: 155, height: 30 }}
													placeholder="e.g. 1.08 or 1/109"
													value={rateInput}
													onChange={(e) => setRateInput(e.target.value)}
													onKeyDown={(e) => {
														if (e.key === "Enter") saveEdit(cur.code);
														if (e.key === "Escape") setEditingCode(null);
													}}
												/>
												<span className={styles.toneQuiet}>{inverted ? cur.code : base}</span>
												<button
													type="button"
													className={styles.iconBtn}
													title="Flip rate direction"
													aria-label="Flip rate direction"
													onClick={() => setInverted((v) => !v)}
												>
													<SvgIcon name="flip" size={14} />
												</button>
												<button
													type="button"
													className={`${styles.btn} ${styles.btnPrimary}`}
													disabled={action.pending}
													onClick={() => saveEdit(cur.code)}
												>
													Save
												</button>
												<button
													type="button"
													className={`${styles.btn} ${styles.btnGhost}`}
													onClick={() => setEditingCode(null)}
												>
													Cancel
												</button>
											</div>
											{editError && <div className={styles.errorBox}>{editError}</div>}
										</div>
									)}
								</div>
							);
						})}
					</div>
				)}
			</div>
		</>
	);
}

// ============================================================================
// CATEGORIES SCREEN
// ============================================================================

function CategoriesScreen({
	data,
	write,
	action,
	onOpenAddCategory,
	showToast,
}: {
	data: LedgerData;
	write: ThingViewProps<typeof LedgerKind, typeof LEDGER_READ>["held"]["can"]["write"];
	action: ReturnType<typeof useAction>;
	onOpenAddCategory: () => void;
	showToast: (kind: "ok" | "err", text: string) => void;
}) {
	const [editingId, setEditingId] = useState<string | null>(null);
	const [editColor, setEditColor] = useState<CategoryColor>("blue");
	const [editIcon, setEditIcon] = useState("tag");

	const txCounts = useMemo(() => {
		const m = new Map<string, number>();
		for (const tx of data.transactions) {
			if (tx.voided || tx.kind === "reversal" || !tx.categoryId) continue;
			m.set(tx.categoryId, (m.get(tx.categoryId) ?? 0) + 1);
		}
		return m;
	}, [data.transactions]);

	const expenses = data.categories.filter((c) => c.kind === "expense" && !c.archived);
	const incomes = data.categories.filter((c) => c.kind === "income" && !c.archived);

	const renderGroup = (title: string, items: CategoryRecord[]) => (
		<>
			<div className={styles.sectionNote}>
				<span className={styles.sectionLabel}>{title}</span>
				<span className={styles.sectionRight}>{items.length} categories</span>
			</div>
			<div className={styles.card}>
				<div className={styles.rowList}>
					{items.map((cat) => {
						const isEditing = editingId === cat.id;
						const count = txCounts.get(cat.id) ?? 0;
						return (
							<div
								key={cat.id}
								className={styles.row}
								style={{ flexDirection: "column", alignItems: "stretch", gap: 10 }}
							>
								<div style={{ display: "flex", alignItems: "center", gap: 12 }}>
									<CategoryTile
										icon={isEditing ? editIcon : cat.icon}
										color={isEditing ? editColor : cat.color}
										size={32}
									/>
									<div className={styles.rowMain}>
										<span className={styles.rowTitle}>{cat.name}</span>
										<span className={styles.rowSub}>
											{cat.groupName} · {count} {count === 1 ? "entry" : "entries"}
										</span>
									</div>
									{write && !isEditing && (
										<button
											type="button"
											className={`${styles.btn} ${styles.btnGhost}`}
											onClick={() => {
												setEditingId(cat.id);
												setEditColor(cat.color);
												setEditIcon(cat.icon);
											}}
										>
											Style
										</button>
									)}
								</div>

								{isEditing && write && (
									<div style={{ paddingLeft: 44, display: "flex", flexDirection: "column", gap: 10 }}>
										<div className={styles.swatchGrid}>
											{CATEGORY_COLORS.map((col) => (
												<button
													key={col}
													type="button"
													aria-label={col}
													className={`${styles.swatch} ${editColor === col ? styles.swatchActive : ""}`}
													style={{ background: CATEGORY_COLOR_HEX[col] }}
													onClick={() => setEditColor(col)}
												/>
											))}
										</div>
										<div className={styles.iconGrid}>
											{CATEGORY_ICONS.map((ic) => (
												<button
													key={ic}
													type="button"
													aria-label={ic}
													className={`${styles.iconPick} ${editIcon === ic ? styles.iconPickActive : ""}`}
													onClick={() => setEditIcon(ic)}
												>
													<SvgIcon name={ic} size={14} />
												</button>
											))}
										</div>
										<div style={{ display: "flex", gap: 8 }}>
											<button
												type="button"
												className={`${styles.btn} ${styles.btnPrimary}`}
												disabled={action.pending}
												onClick={async () => {
													const r = await action.run((ctx) =>
														write.styleCategory(
															{ categoryId: cat.id, color: editColor, icon: editIcon },
															ctx,
														),
													);
													if (r.kind === "done") {
														setEditingId(null);
														showToast("ok", `Updated "${cat.name}".`);
													} else if (r.kind === "failed") {
														showToast("err", r.error);
													}
												}}
											>
												Save
											</button>
											<button
												type="button"
												className={`${styles.btn} ${styles.btnGhost}`}
												onClick={() => setEditingId(null)}
											>
												Cancel
											</button>
										</div>
									</div>
								)}
							</div>
						);
					})}
				</div>
			</div>
		</>
	);

	return (
		<>
			<div className={styles.pageHeader}>
				<h1 className={styles.pageTitle}>Categories</h1>
				<div className={styles.headerActions}>
					{write && (
						<button type="button" className={`${styles.btn} ${styles.btnSubtle}`} onClick={onOpenAddCategory}>
							<SvgIcon name="plus" size={14} />
							<span>Add category</span>
						</button>
					)}
				</div>
			</div>
			{renderGroup("Expense categories", expenses)}
			{renderGroup("Income categories", incomes)}
		</>
	);
}

// ============================================================================
// QUICK ENTRY MODAL (Spend / Income / Transfer / Balance)
// ============================================================================

function QuickEntryModal({
	data,
	today,
	initialTab,
	write,
	action,
	onClose,
	showToast,
}: {
	data: LedgerData;
	today: string;
	initialTab: QuickTab;
	write: NonNullable<ThingViewProps<typeof LedgerKind, typeof LEDGER_READ>["held"]["can"]["write"]>;
	action: ReturnType<typeof useAction>;
	onClose: () => void;
	showToast: (kind: "ok" | "err", text: string) => void;
}) {
	const activeAccounts = useMemo(() => data.accounts.filter((a) => !a.archived), [data.accounts]);
	const expenseCats = useMemo(
		() => data.categories.filter((c) => c.kind === "expense" && !c.archived),
		[data.categories],
	);
	const incomeCats = useMemo(
		() => data.categories.filter((c) => c.kind === "income" && !c.archived),
		[data.categories],
	);

	const [tab, setTab] = useState<QuickTab>(initialTab);
	const [amount, setAmount] = useState("");
	const [date, setDate] = useState(today);
	const [accountId, setAccountId] = useState(activeAccounts[0]?.id ?? "");
	const [toAccountId, setToAccountId] = useState(activeAccounts[1]?.id ?? activeAccounts[0]?.id ?? "");
	const [toAmount, setToAmount] = useState("");
	const [currency, setCurrency] = useState(activeAccounts[0]?.currency ?? data.baseCurrency);
	const [categoryId, setCategoryId] = useState(expenseCats[0]?.id ?? "");
	const [payee, setPayee] = useState("");
	const [note, setNote] = useState("");
	const [error, setError] = useState<string | null>(null);

	const selectedAcct = activeAccounts.find((a) => a.id === accountId);
	const selectedToAcct = activeAccounts.find((a) => a.id === toAccountId);

	const switchTab = (next: QuickTab) => {
		setTab(next);
		setError(null);
		if (next === "spend") setCategoryId(expenseCats[0]?.id ?? "");
		if (next === "income") setCategoryId(incomeCats[0]?.id ?? "");
		if (selectedAcct) setCurrency(selectedAcct.currency);
	};

	// Live cross-currency conversion preview
	const conversionPreview = useMemo(() => {
		if (!amount.trim() || !selectedAcct) return null;
		try {
			if (tab === "spend" || tab === "income") {
				if (currency === selectedAcct.currency) return null;
				const inCur = data.currencies.find((c) => c.code === currency);
				const outCur = data.currencies.find((c) => c.code === selectedAcct.currency);
				if (!inCur || !outCur) return null;
				const minor = parseDecimalToMinor(amount, inCur.exponent);
				const converted = convertBetweenCurrencies(data, minor, inCur.code, outCur.code, date);
				const formatted = formatMinor(converted, outCur.exponent, outCur.symbol, outCur.code);
				return tab === "spend"
					? `≈ ${formatted} will come out of ${selectedAcct.name}.`
					: `≈ ${formatted} will be added to ${selectedAcct.name}.`;
			}
			if (
				tab === "transfer" &&
				selectedToAcct &&
				selectedToAcct.currency !== selectedAcct.currency &&
				!toAmount.trim()
			) {
				const fromCur = data.currencies.find((c) => c.code === selectedAcct.currency);
				const toCur = data.currencies.find((c) => c.code === selectedToAcct.currency);
				if (!fromCur || !toCur) return null;
				const minor = parseDecimalToMinor(amount, fromCur.exponent);
				const converted = convertBetweenCurrencies(data, minor, fromCur.code, toCur.code, date);
				const formatted = formatMinor(converted, toCur.exponent, toCur.symbol, toCur.code);
				return `≈ ${formatted} will arrive in ${selectedToAcct.name} (leave To amount blank to use stored rate).`;
			}
		} catch {
			return null;
		}
		return null;
	}, [amount, tab, currency, selectedAcct, selectedToAcct, toAmount, data, date]);

	const handleSubmit = useCallback(async () => {
		setError(null);
		if (activeAccounts.length === 0) {
			setError("Add an account in Balances before recording an entry.");
			return;
		}
		if (tab === "spend") {
			const res = await action.run((ctx) =>
				write.recordSpend(
					{
						accountId,
						categoryId: categoryId || undefined,
						amount,
						currency,
						payee,
						note,
						date,
						actor: "app",
					},
					ctx,
				),
			);
			if (res.kind === "done") {
				showToast("ok", `Recorded spend "${res.value.transaction.payee}".`);
				onClose();
			} else if (res.kind === "failed") {
				setError(res.error);
			}
		} else if (tab === "income") {
			const res = await action.run((ctx) =>
				write.recordIncome(
					{
						accountId,
						categoryId: categoryId || undefined,
						amount,
						currency,
						payee,
						note,
						date,
						actor: "app",
					},
					ctx,
				),
			);
			if (res.kind === "done") {
				showToast("ok", `Recorded income "${res.value.transaction.payee}".`);
				onClose();
			} else if (res.kind === "failed") {
				setError(res.error);
			}
		} else if (tab === "transfer") {
			const res = await action.run((ctx) =>
				write.recordTransfer(
					{
						fromAccountId: accountId,
						toAccountId,
						amount,
						...(toAmount.trim() ? { toAmount } : {}),
						payee,
						note,
						date,
						actor: "app",
					},
					ctx,
				),
			);
			if (res.kind === "done") {
				showToast("ok", "Recorded transfer.");
				onClose();
			} else if (res.kind === "failed") {
				setError(res.error);
			}
		} else {
			const res = await action.run((ctx) =>
				write.setBalance({ accountId, target: amount, date, note, actor: "app" }, ctx),
			);
			if (res.kind === "done") {
				showToast("ok", `Updated balance for ${selectedAcct?.name ?? "account"}.`);
				onClose();
			} else if (res.kind === "failed") {
				setError(res.error);
			}
		}
	}, [
		activeAccounts.length,
		tab,
		action,
		write,
		accountId,
		categoryId,
		amount,
		currency,
		payee,
		note,
		date,
		toAccountId,
		toAmount,
		selectedAcct?.name,
		showToast,
		onClose,
	]);

	// Cmd+Enter saves open modal
	useEffect(() => {
		const onKey = (e: KeyboardEvent) => {
			if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
				e.preventDefault();
				handleSubmit();
			}
		};
		window.addEventListener("keydown", onKey);
		return () => window.removeEventListener("keydown", onKey);
	}, [handleSubmit]);

	const currentCats = tab === "income" ? incomeCats : expenseCats;

	return (
		<div className={styles.modalBackdrop}>
			<button type="button" className={styles.modalScrim} aria-label="Close Quick entry" onClick={onClose} />
			<div className={styles.modal} role="dialog" aria-label="Quick entry">
				<div className={styles.modalHeader}>
					<h2 className={styles.modalTitle}>Quick entry</h2>
					<button type="button" className={styles.iconBtn} aria-label="Close" onClick={onClose}>
						<SvgIcon name="close" size={16} />
					</button>
				</div>

				<div className={styles.modalTabs}>
					{(
						[
							["spend", "Spend"],
							["income", "Income"],
							["transfer", "Transfer"],
							["balance", "Balance"],
						] as const
					).map(([id, label]) => (
						<button
							key={id}
							type="button"
							className={`${styles.modalTab} ${tab === id ? styles.modalTabActive : ""}`}
							onClick={() => switchTab(id)}
						>
							{label}
						</button>
					))}
				</div>

				{tab === "spend" || tab === "income" ? (
					<>
						<div className={styles.fieldRow}>
							<label className={styles.field} style={{ flex: 2 }}>
								<span className={styles.fieldLabel}>Amount ({currency})</span>
								<input
									type="text"
									className={`${styles.input} ${styles.tabular}`}
									placeholder="0.00"
									value={amount}
									onChange={(e) => setAmount(e.target.value)}
								/>
							</label>
							<label className={styles.field} style={{ flex: 1 }}>
								<span className={styles.fieldLabel}>Currency</span>
								<select
									className={styles.select}
									value={currency}
									onChange={(e) => setCurrency(e.target.value)}
								>
									{data.currencies.map((c) => (
										<option key={c.code} value={c.code}>
											{c.code}
										</option>
									))}
								</select>
							</label>
							<label className={styles.field} style={{ flex: 1.3 }}>
								<span className={styles.fieldLabel}>Date</span>
								<input
									type="date"
									className={styles.input}
									value={date}
									onChange={(e) => setDate(e.target.value)}
								/>
							</label>
						</div>

						{conversionPreview && <span className={styles.hintText}>{conversionPreview}</span>}

						<div className={styles.fieldRow}>
							<label className={styles.field}>
								<span className={styles.fieldLabel}>Account</span>
								<select
									className={styles.select}
									value={accountId}
									onChange={(e) => {
										const nextId = e.target.value;
										setAccountId(nextId);
										const a = activeAccounts.find((x) => x.id === nextId);
										if (a) setCurrency(a.currency);
									}}
								>
									{activeAccounts.map((a) => (
										<option key={a.id} value={a.id}>
											{a.name} ({a.currency})
										</option>
									))}
								</select>
							</label>

							<label className={styles.field}>
								<span className={styles.fieldLabel}>Category</span>
								<select
									className={styles.select}
									value={categoryId}
									onChange={(e) => setCategoryId(e.target.value)}
								>
									{currentCats.map((c) => (
										<option key={c.id} value={c.id}>
											{c.name}
										</option>
									))}
								</select>
							</label>
						</div>

						<label className={styles.field}>
							<span className={styles.fieldLabel}>Payee</span>
							<input
								type="text"
								className={styles.input}
								placeholder={tab === "spend" ? "Shop, restaurant, landlord..." : "Employer, client..."}
								value={payee}
								onChange={(e) => setPayee(e.target.value)}
							/>
						</label>

						<label className={styles.field}>
							<span className={styles.fieldLabel}>Note (optional)</span>
							<input
								type="text"
								className={styles.input}
								placeholder="Anything to remember"
								value={note}
								onChange={(e) => setNote(e.target.value)}
							/>
						</label>
					</>
				) : tab === "transfer" ? (
					<>
						<div className={styles.fieldRow}>
							<label className={styles.field}>
								<span className={styles.fieldLabel}>From account</span>
								<select
									className={styles.select}
									value={accountId}
									onChange={(e) => setAccountId(e.target.value)}
								>
									{activeAccounts.map((a) => (
										<option key={a.id} value={a.id}>
											{a.name} ({a.currency})
										</option>
									))}
								</select>
							</label>
							<label className={styles.field}>
								<span className={styles.fieldLabel}>To account</span>
								<select
									className={styles.select}
									value={toAccountId}
									onChange={(e) => setToAccountId(e.target.value)}
								>
									{activeAccounts.map((a) => (
										<option key={a.id} value={a.id}>
											{a.name} ({a.currency})
										</option>
									))}
								</select>
							</label>
						</div>

						<div className={styles.fieldRow}>
							<label className={styles.field}>
								<span className={styles.fieldLabel}>Amount ({selectedAcct?.currency ?? ""})</span>
								<input
									type="text"
									className={`${styles.input} ${styles.tabular}`}
									placeholder="0.00"
									value={amount}
									onChange={(e) => setAmount(e.target.value)}
								/>
							</label>
							{selectedAcct && selectedToAcct && selectedAcct.currency !== selectedToAcct.currency && (
								<label className={styles.field}>
									<span className={styles.fieldLabel}>Received ({selectedToAcct.currency}, optional)</span>
									<input
										type="text"
										className={`${styles.input} ${styles.tabular}`}
										placeholder="Auto from FX"
										value={toAmount}
										onChange={(e) => setToAmount(e.target.value)}
									/>
								</label>
							)}
							<label className={styles.field} style={{ flex: "0 0 140px" }}>
								<span className={styles.fieldLabel}>Date</span>
								<input
									type="date"
									className={styles.input}
									value={date}
									onChange={(e) => setDate(e.target.value)}
								/>
							</label>
						</div>

						{conversionPreview && <span className={styles.hintText}>{conversionPreview}</span>}

						<label className={styles.field}>
							<span className={styles.fieldLabel}>Note (optional)</span>
							<input
								type="text"
								className={styles.input}
								placeholder="Exchange office, top up..."
								value={note}
								onChange={(e) => setNote(e.target.value)}
							/>
						</label>
					</>
				) : (
					<>
						<div className={styles.fieldRow}>
							<label className={styles.field}>
								<span className={styles.fieldLabel}>Account</span>
								<select
									className={styles.select}
									value={accountId}
									onChange={(e) => setAccountId(e.target.value)}
								>
									{activeAccounts.map((a) => (
										<option key={a.id} value={a.id}>
											{a.name} ({a.currency})
										</option>
									))}
								</select>
							</label>
							<label className={styles.field} style={{ flex: "0 0 140px" }}>
								<span className={styles.fieldLabel}>As of</span>
								<input
									type="date"
									className={styles.input}
									value={date}
									onChange={(e) => setDate(e.target.value)}
								/>
							</label>
						</div>

						<label className={styles.field}>
							<span className={styles.fieldLabel}>
								{selectedAcct?.accountType === "liability"
									? `Amount owed (${selectedAcct.currency})`
									: `Actual balance (${selectedAcct?.currency ?? ""})`}
							</span>
							<input
								type="text"
								className={`${styles.input} ${styles.tabular}`}
								placeholder="e.g. 5120.40"
								value={amount}
								onChange={(e) => setAmount(e.target.value)}
							/>
						</label>

						<label className={styles.field}>
							<span className={styles.fieldLabel}>Note (optional)</span>
							<input
								type="text"
								className={styles.input}
								placeholder="Bank app check..."
								value={note}
								onChange={(e) => setNote(e.target.value)}
							/>
						</label>
					</>
				)}

				{error && <div className={styles.errorBox}>{error}</div>}

				<div className={styles.modalFoot}>
					<button type="button" className={`${styles.btn} ${styles.btnGhost}`} onClick={onClose}>
						Cancel
					</button>
					<button
						type="button"
						className={`${styles.btn} ${styles.btnPrimary}`}
						disabled={action.pending}
						onClick={handleSubmit}
					>
						Save ⌘↵
					</button>
				</div>
			</div>
		</div>
	);
}

// ============================================================================
// ADD ACCOUNT / CURRENCY / CATEGORY MODALS
// ============================================================================

function AddAccountModal({
	data,
	today,
	write,
	action,
	onClose,
	showToast,
}: {
	data: LedgerData;
	today: string;
	write: NonNullable<ThingViewProps<typeof LedgerKind, typeof LEDGER_READ>["held"]["can"]["write"]>;
	action: ReturnType<typeof useAction>;
	onClose: () => void;
	showToast: (kind: "ok" | "err", text: string) => void;
}) {
	const [name, setName] = useState("");
	const [accountType, setAccountType] = useState<AccountType>("asset");
	const [currency, setCurrency] = useState(data.baseCurrency);
	const [institution, setInstitution] = useState("");
	const [openingBalance, setOpeningBalance] = useState("");
	const [error, setError] = useState<string | null>(null);

	const submit = async () => {
		setError(null);
		const res = await action.run((ctx) =>
			write.addAccount(
				{
					name,
					accountType,
					currency,
					institution,
					...(openingBalance.trim() ? { openingBalance, date: today } : {}),
					actor: "app",
				},
				ctx,
			),
		);
		if (res.kind === "done") {
			showToast("ok", `Added account "${res.value.account.name}".`);
			onClose();
		} else if (res.kind === "failed") {
			setError(res.error);
		}
	};

	return (
		<div className={styles.modalBackdrop}>
			<button type="button" className={styles.modalScrim} aria-label="Close Add account" onClick={onClose} />
			<div className={styles.modal} role="dialog" aria-label="Add account">
				<div className={styles.modalHeader}>
					<h2 className={styles.modalTitle}>Add account</h2>
					<button type="button" className={styles.iconBtn} aria-label="Close" onClick={onClose}>
						<SvgIcon name="close" size={16} />
					</button>
				</div>

				<label className={styles.field}>
					<span className={styles.fieldLabel}>Name</span>
					<input
						type="text"
						className={styles.input}
						placeholder="e.g. Checking, Savings, Travel EUR"
						value={name}
						onChange={(e) => setName(e.target.value)}
					/>
				</label>

				<div className={styles.fieldRow}>
					<label className={styles.field}>
						<span className={styles.fieldLabel}>Type</span>
						<select
							className={styles.select}
							value={accountType}
							onChange={(e) => setAccountType(e.target.value as AccountType)}
						>
							<option value="asset">Asset (bank, cash, wallet)</option>
							<option value="liability">Liability (credit card, loan)</option>
						</select>
					</label>

					<label className={styles.field}>
						<span className={styles.fieldLabel}>Currency</span>
						<select className={styles.select} value={currency} onChange={(e) => setCurrency(e.target.value)}>
							{data.currencies.map((c) => (
								<option key={c.code} value={c.code}>
									{c.code} ({c.symbol})
								</option>
							))}
						</select>
					</label>
				</div>

				<div className={styles.fieldRow}>
					<label className={styles.field}>
						<span className={styles.fieldLabel}>Institution (optional)</span>
						<input
							type="text"
							className={styles.input}
							placeholder="Bank or platform"
							value={institution}
							onChange={(e) => setInstitution(e.target.value)}
						/>
					</label>

					<label className={styles.field}>
						<span className={styles.fieldLabel}>Opening balance ({currency})</span>
						<input
							type="text"
							className={`${styles.input} ${styles.tabular}`}
							placeholder="0.00"
							value={openingBalance}
							onChange={(e) => setOpeningBalance(e.target.value)}
						/>
					</label>
				</div>

				{error && <div className={styles.errorBox}>{error}</div>}

				<div className={styles.modalFoot}>
					<button type="button" className={`${styles.btn} ${styles.btnGhost}`} onClick={onClose}>
						Cancel
					</button>
					<button
						type="button"
						className={`${styles.btn} ${styles.btnPrimary}`}
						disabled={action.pending || !name.trim()}
						onClick={submit}
					>
						Add account
					</button>
				</div>
			</div>
		</div>
	);
}

function AddCurrencyModal({
	write,
	action,
	onClose,
	showToast,
}: {
	write: NonNullable<ThingViewProps<typeof LedgerKind, typeof LEDGER_READ>["held"]["can"]["write"]>;
	action: ReturnType<typeof useAction>;
	onClose: () => void;
	showToast: (kind: "ok" | "err", text: string) => void;
}) {
	const [code, setCode] = useState("");
	const [name, setName] = useState("");
	const [symbol, setSymbol] = useState("");
	const [exponent, setExponent] = useState("2");
	const [kind, setKind] = useState<CurrencyKind>("fiat");
	const [error, setError] = useState<string | null>(null);

	const submit = async () => {
		setError(null);
		const expNum = Number.parseInt(exponent, 10);
		if (Number.isNaN(expNum) || expNum < 0 || expNum > 10) {
			setError("Decimal places must be between 0 and 10.");
			return;
		}
		const res = await action.run((ctx) =>
			write.addCurrency(
				{ code, name: name || code.toUpperCase(), symbol: symbol || code.toUpperCase(), exponent: expNum, kind },
				ctx,
			),
		);
		if (res.kind === "done") {
			showToast("ok", `Added currency ${res.value.currency.code}.`);
			onClose();
		} else if (res.kind === "failed") {
			setError(res.error);
		}
	};

	return (
		<div className={styles.modalBackdrop}>
			<button type="button" className={styles.modalScrim} aria-label="Close Add currency" onClick={onClose} />
			<div className={styles.modal} role="dialog" aria-label="Add currency">
				<div className={styles.modalHeader}>
					<h2 className={styles.modalTitle}>Add currency</h2>
					<button type="button" className={styles.iconBtn} aria-label="Close" onClick={onClose}>
						<SvgIcon name="close" size={16} />
					</button>
				</div>

				<div className={styles.fieldRow}>
					<label className={styles.field}>
						<span className={styles.fieldLabel}>Code</span>
						<input
							type="text"
							className={styles.input}
							placeholder="e.g. TRY, SOL, CHF"
							value={code}
							onChange={(e) => setCode(e.target.value.toUpperCase())}
						/>
					</label>
					<label className={styles.field}>
						<span className={styles.fieldLabel}>Symbol</span>
						<input
							type="text"
							className={styles.input}
							placeholder="e.g. ₺, SOL"
							value={symbol}
							onChange={(e) => setSymbol(e.target.value)}
						/>
					</label>
				</div>

				<label className={styles.field}>
					<span className={styles.fieldLabel}>Name</span>
					<input
						type="text"
						className={styles.input}
						placeholder="e.g. Turkish Lira"
						value={name}
						onChange={(e) => setName(e.target.value)}
					/>
				</label>

				<div className={styles.fieldRow}>
					<label className={styles.field}>
						<span className={styles.fieldLabel}>Kind</span>
						<select
							className={styles.select}
							value={kind}
							onChange={(e) => setKind(e.target.value as CurrencyKind)}
						>
							<option value="fiat">Fiat</option>
							<option value="crypto">Crypto</option>
						</select>
					</label>
					<label className={styles.field}>
						<span className={styles.fieldLabel}>Decimal places</span>
						<input
							type="number"
							min={0}
							max={10}
							className={`${styles.input} ${styles.tabular}`}
							value={exponent}
							onChange={(e) => setExponent(e.target.value)}
						/>
					</label>
				</div>

				{error && <div className={styles.errorBox}>{error}</div>}

				<div className={styles.modalFoot}>
					<button type="button" className={`${styles.btn} ${styles.btnGhost}`} onClick={onClose}>
						Cancel
					</button>
					<button
						type="button"
						className={`${styles.btn} ${styles.btnPrimary}`}
						disabled={action.pending || !code.trim()}
						onClick={submit}
					>
						Add currency
					</button>
				</div>
			</div>
		</div>
	);
}

function AddCategoryModal({
	write,
	action,
	onClose,
	showToast,
}: {
	write: NonNullable<ThingViewProps<typeof LedgerKind, typeof LEDGER_READ>["held"]["can"]["write"]>;
	action: ReturnType<typeof useAction>;
	onClose: () => void;
	showToast: (kind: "ok" | "err", text: string) => void;
}) {
	const [name, setName] = useState("");
	const [kind, setKind] = useState<CategoryKind>("expense");
	const [groupName, setGroupName] = useState("Lifestyle");
	const [color, setColor] = useState<CategoryColor>("blue");
	const [icon, setIcon] = useState("tag");
	const [error, setError] = useState<string | null>(null);

	const submit = async () => {
		setError(null);
		const res = await action.run((ctx) => write.addCategory({ name, kind, groupName, color, icon }, ctx));
		if (res.kind === "done") {
			showToast("ok", `Added category "${res.value.category.name}".`);
			onClose();
		} else if (res.kind === "failed") {
			setError(res.error);
		}
	};

	return (
		<div className={styles.modalBackdrop}>
			<button type="button" className={styles.modalScrim} aria-label="Close Add category" onClick={onClose} />
			<div className={styles.modal} role="dialog" aria-label="Add category">
				<div className={styles.modalHeader}>
					<h2 className={styles.modalTitle}>Add category</h2>
					<button type="button" className={styles.iconBtn} aria-label="Close" onClick={onClose}>
						<SvgIcon name="close" size={16} />
					</button>
				</div>

				<div className={styles.fieldRow}>
					<label className={styles.field}>
						<span className={styles.fieldLabel}>Name</span>
						<input
							type="text"
							className={styles.input}
							placeholder="e.g. Pet Care, Gifts"
							value={name}
							onChange={(e) => setName(e.target.value)}
						/>
					</label>
					<label className={styles.field}>
						<span className={styles.fieldLabel}>Kind</span>
						<select
							className={styles.select}
							value={kind}
							onChange={(e) => setKind(e.target.value as CategoryKind)}
						>
							<option value="expense">Expense</option>
							<option value="income">Income</option>
						</select>
					</label>
				</div>

				<label className={styles.field}>
					<span className={styles.fieldLabel}>Group</span>
					<input
						type="text"
						className={styles.input}
						placeholder="Food, Living, Lifestyle..."
						value={groupName}
						onChange={(e) => setGroupName(e.target.value)}
					/>
				</label>

				<div className={styles.field}>
					<span className={styles.fieldLabel}>Color</span>
					<div className={styles.swatchGrid}>
						{CATEGORY_COLORS.map((col) => (
							<button
								key={col}
								type="button"
								aria-label={col}
								className={`${styles.swatch} ${color === col ? styles.swatchActive : ""}`}
								style={{ background: CATEGORY_COLOR_HEX[col] }}
								onClick={() => setColor(col)}
							/>
						))}
					</div>
				</div>

				<div className={styles.field}>
					<span className={styles.fieldLabel}>Icon</span>
					<div className={styles.iconGrid}>
						{CATEGORY_ICONS.map((ic) => (
							<button
								key={ic}
								type="button"
								aria-label={ic}
								className={`${styles.iconPick} ${icon === ic ? styles.iconPickActive : ""}`}
								onClick={() => setIcon(ic)}
							>
								<SvgIcon name={ic} size={14} />
							</button>
						))}
					</div>
				</div>

				{error && <div className={styles.errorBox}>{error}</div>}

				<div className={styles.modalFoot}>
					<button type="button" className={`${styles.btn} ${styles.btnGhost}`} onClick={onClose}>
						Cancel
					</button>
					<button
						type="button"
						className={`${styles.btn} ${styles.btnPrimary}`}
						disabled={action.pending || !name.trim()}
						onClick={submit}
					>
						Add category
					</button>
				</div>
			</div>
		</div>
	);
}

// ============================================================================
// DISPLAY HELPERS
// ============================================================================

function formatTxDisplay(
	tx: TransactionRecord,
	accountName: string,
	toAccountName: string,
	cat: CategoryRecord | undefined,
	cur: { exponent: number; symbol: string; code: string } | undefined,
	toCur?: { exponent: number; symbol: string; code: string },
): {
	icon: string;
	color: CategoryColor;
	title: string;
	subtitle: string;
	amountText: string;
	secondaryAmount?: string;
	toneClass: string;
} {
	const exp = cur?.exponent ?? 2;
	const sym = cur?.symbol ?? tx.currency;
	const code = cur?.code ?? tx.currency;
	const amt = BigInt(tx.amountMinor);

	if (tx.kind === "spend") {
		return {
			icon: cat?.icon ?? "tag",
			color: cat?.color ?? "gray",
			title: tx.payee || cat?.name || "Spend",
			subtitle: `${cat?.name ?? "Uncategorized"} · ${accountName}`,
			amountText: formatMinor(-amt, exp, sym, code),
			toneClass: styles.toneNegative,
		};
	}

	if (tx.kind === "income") {
		return {
			icon: cat?.icon ?? "banknote",
			color: cat?.color ?? "green",
			title: tx.payee || cat?.name || "Income",
			subtitle: `${cat?.name ?? "Income"} · ${accountName}`,
			amountText: formatMinor(amt, exp, sym, code, { showPlus: true }),
			toneClass: styles.tonePositive,
		};
	}

	if (tx.kind === "transfer") {
		let secondaryAmount: string | undefined;
		if (tx.toCurrency && tx.toCurrency !== tx.currency && tx.toAmountMinor) {
			const te = toCur?.exponent ?? 2;
			const ts = toCur?.symbol ?? tx.toCurrency;
			secondaryAmount = formatMinor(BigInt(tx.toAmountMinor), te, ts, tx.toCurrency);
		}
		return {
			icon: "transfer",
			color: "gray",
			title: tx.payee || `Transfer to ${toAccountName}`,
			subtitle: `Transfer · ${accountName} → ${toAccountName}`,
			amountText: formatMinor(amt, exp, sym, code, { showSign: false }),
			secondaryAmount,
			toneClass: styles.toneNeutral,
		};
	}

	if (tx.kind === "opening") {
		return {
			icon: "adjustment",
			color: "gray",
			title: tx.payee || "Opening Balance",
			subtitle: `Opening · ${accountName}`,
			amountText: formatMinor(amt, exp, sym, code, { showPlus: true }),
			toneClass: styles.toneQuiet,
		};
	}

	if (tx.kind === "adjustment") {
		return {
			icon: "adjustment",
			color: "gray",
			title: tx.payee || "Balance Adjustment",
			subtitle: `Adjustment · ${accountName}`,
			amountText: formatMinor(amt, exp, sym, code, { showPlus: true }),
			toneClass: styles.toneWarn,
		};
	}

	// Reversal
	return {
		icon: "adjustment",
		color: "gray",
		title: tx.payee || "Reversal",
		subtitle: tx.toAccountId ? `Reversal · ${accountName} → ${toAccountName}` : `Reversal · ${accountName}`,
		amountText: formatMinor(amt, exp, sym, code, { showPlus: true }),
		toneClass: styles.toneQuiet,
	};
}
