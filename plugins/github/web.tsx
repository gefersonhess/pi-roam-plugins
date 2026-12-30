// Web facet of `gefersonhess.github`: registers the Settings face for `GithubConfigKind` (`configuration: true`).

import { defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import { LanIcon, thingPage } from "@earendil-works/pi-roam/v1/web";
import { GithubConfigKind } from "./contract.ts";
import { messages } from "./messages.ts";
import { GITHUB_CONFIG_READ, GithubSettings } from "./src/github-settings.tsx";

export default defineFacet((_host, self) => {
	thingPage(self, GithubConfigKind, {
		title: messages.message("configTitle"),
		icon: LanIcon,
		views: [],
		configuration: true,
		settings: {
			component: GithubSettings,
			read: GITHUB_CONFIG_READ,
		},
		hiddenLine: messages.message("configHidden"),
	});

	self.contribute(Translations, messages.translations);
});
