#!/usr/bin/env node

import { Command } from "commander";
import { pushCommand } from "./push";
import packageJson from "../../package.json";
import { generateCommand } from "./generate";

export function getVersion(): string {
	return packageJson.version;
}

const program = new Command();

program
	.name("mizu")
	.description(
		"Agent-native billing framework. Define plans and entitlements in code.",
	)
	.version(getVersion(), "-v, --version", "display version number");

program.addCommand(generateCommand);
program.addCommand(pushCommand);

try {
	program.parse();
} catch (error) {
	console.error(error);
}
