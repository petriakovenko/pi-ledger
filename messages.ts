// The plugin's texts people read: its ticks' labels, its kind's and view's titles.

import { ledgerPlugin } from "./plugin.ts";

export const messages = ledgerPlugin.messages({
	en: {
		kindTitle: "Ledger",
		view: "Overview",
		tickRead: "Read",
		tickWrite: "Record & edit",
	},
	de: {
		kindTitle: "Haushaltsbuch",
		view: "Übersicht",
		tickRead: "Lesen",
		tickWrite: "Erfassen & bearbeiten",
	},
});
