import { agentsPlugin } from "./plugin.ts";

export const messages = agentsPlugin.messages({
	en: {
		agents: "agents",
		grouped: "grouped",
		priority: "priority",
		order: (order: string) => `Order: ${order}`,
		none: "no agents running",
		more: "more",
		prioritize: (project: string) => `Prioritize ${project}`,
		unprioritize: (project: string) => `Stop prioritizing ${project}`,
		blocked: "blocked",
		failed: "failed",
		done: "done",
		working: "working",
		idle: "idle",
	},
});
