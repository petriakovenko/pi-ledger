# Ledger

A personal accounting ledger for [Pi Roam](https://pi.dev): local-first, multi-currency and double-entry. Track accounts, spending, income and exchange rates in a dashboard, and let your agents record and report for you. Inspired by [BloodMoney](https://github.com/petriakovenko/bloodmoney).

![The Ledger overview with demo data: net worth, monthly cashflow, accounts, recent activity and spending by category](docs/images/overview.png)

## Install

On the Plugins page choose **Add plugin** and enter `git:github.com/petriakovenko/pi-ledger`, or run:

```sh
pi-roam plugin install git:github.com/petriakovenko/pi-ledger
```

Then add a **Ledger** to a project or session. Agents get the ledger's tools wherever they can reach one.

A plugin's server code runs with access to all of your Pi's data, so read the source before you install it.

## Your data

Ledgers are stored in your own Pi. The plugin contacts the network only when you press **Refresh rates**: it asks open.er-api.com and CoinGecko for current rates, never sending balances or transactions.

## Features

- **Overview dashboard**: Net worth, This month cashflow, Avg monthly spend, interactive 30-day Net worth & Cashflow charts, top Accounts, Recent activity, and Spending this month category bars.
- **Ledger**: Full transaction history with search, kind filters (`Spend`, `Income`, `Transfer`, `Adjust`), date ranges (`All`, `Month`, `30d`, `90d`, `Custom`), account/category drill-down, and append-only two-step Voiding.
- **Balances**: Exact BigInt multi-currency balances across fiat & crypto (up to 8+ decimal places), labeled equity balance adjustments (`Set balance`), strict statement reconciliation (`Reconcile`), account creation, renaming, and archiving.
- **Currencies & FX**: Exact rational exchange rates (`rateNum / rateDen`), historical rate precedence, **Refresh rates** (current market rates from open.er-api.com and CoinGecko, no key), inline editing with direction flip (`1 EUR = X USD` / `1 USD = X RSD`), and adding/removing currencies.
- **Categories**: Expense and income categories with customizable colors and icons.
- **Quick Entry (`⌘N`)**: Spend, Income, Transfer, and Balance tabs with live cross-currency conversion previews and keyboard shortcuts (`⌘N`, `⌘1–5`, `⌘↵`, `Esc`).
- **Agent tools (`petriakovenko__ledger__ledger__*`)**: 25 structured tools given only to sessions that can reach a ledger (one in a project: that project and its sessions), so agents there can record spends, incomes, transfers, void entries, update balances, reconcile, manage accounts/categories/currencies/FX rates, and run reports live.

## Development

Needs Node 26.15.1 or newer.

```sh
npm install --ignore-scripts
npm run check
npm test
npm run test:page
```

## License

[MIT](LICENSE)
