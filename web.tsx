// The ledger on the page: registers the kind's title, icon, view, and @mention support.
import { defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import { MonitoringIcon, thingPage } from "@earendil-works/pi-roam/v1/web";
import { thingMention } from "@earendil-works/pi-roam/v1/web/mentions";
import { LedgerKind, LedgerView } from "./contract.ts";
import { LEDGER_READ, LedgerScreen } from "./ledger-view.tsx";
import { messages } from "./messages.ts";

export default defineFacet((_host, self) => {
	thingPage(self, LedgerKind, {
		title: messages.message("kindTitle"),
		icon: MonitoringIcon,
		views: [
			{
				id: LedgerView,
				title: messages.message("view"),
				area: "main",
				component: LedgerScreen,
				read: LEDGER_READ,
				keepMounted: true,
			},
		],
	});
	thingMention(self, LedgerKind, { title: messages.message("kindTitle"), icon: MonitoringIcon });
	self.contribute(Translations, messages.translations);
});
