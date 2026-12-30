import { githubPlugin } from "./plugin.ts";

export const messages = githubPlugin.messages({
	en: {
		configTitle: "GitHub hosts",
		configHidden: "No GitHub hosts configured here.",
		tickRead: "Read GitHub host status",
		tickEdit: "Edit GitHub hosts and tokens",
		invalidHost: "Give a valid GitHub hostname (for example github.com or github.concur.com).",
		emptyToken: "Token cannot be empty.",
		hostNotFound: "GitHub host profile not found.",
		missingCredential: "No PAT sealed in Vault and no configured environment variable is set for this host.",
	},
	de: {
		configTitle: "GitHub-Hosts",
		configHidden: "Hier sind keine GitHub-Hosts konfiguriert.",
		tickRead: "GitHub-Host-Status lesen",
		tickEdit: "GitHub-Hosts und Tokens bearbeiten",
		invalidHost: "Bitte einen gültigen GitHub-Hostnamen angeben (z. B. github.com oder github.concur.com).",
		emptyToken: "Token darf nicht leer sein.",
		hostNotFound: "GitHub-Host-Profil nicht gefunden.",
		missingCredential: "Kein PAT im Vault gespeichert und keine Umgebungsvariable für diesen Host gesetzt.",
	},
});
