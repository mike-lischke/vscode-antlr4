/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import { spawn } from "node:child_process";
import * as path from "node:path";
import { StringDecoder } from "node:string_decoder";
import { fileURLToPath } from "node:url";

/** Runs the extension-host tests through `@vscode/test-cli` while filtering VS Code platform log noise. */
class RunE2e {
    private static readonly ansiPattern = new RegExp(`${String.fromCharCode(27)}\\[[0-9;]*m`, "g");
    private static readonly dbusErrorPattern = /^\[\d+:\d+\/[^:]+:ERROR:dbus\//;
    private static readonly noisePrefixes = [
        "[main ",
        "[File Watcher (node.js)]",
        "Via 'product.json",
        "Started local extension host",
        "Loading development extension at",
        "Extension host with pid",
        "Started initializing default profile extensions",
        "Completed initializing default profile extensions",
        "Settings Sync:",
        "update#",
        "(node:",
        "(Use `",
        "[RemoteAgentHost",
        "[AgentHost",
        "[AgentPluginRepositoryService]",
        "[AccountPolicyGate]",
        "[CloudSandbox",
        "[ChatModelSelection]",
        "[GitService]",
    ];

    public static main(): Promise<void> {
        const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
        const cliPath = path.join(root, "node_modules", "@vscode", "test-cli", "out", "bin.mjs");
        const child = spawn(process.execPath, [cliPath, ...process.argv.slice(2)], {
            cwd: process.cwd(),
            env: process.env,
            stdio: ["inherit", "pipe", "pipe"],
        });

        RunE2e.filterStream(child.stdout, process.stdout);
        RunE2e.filterStream(child.stderr, process.stderr);

        return new Promise<void>((resolve, reject) => {
            child.on("error", reject);
            child.on("close", (code) => {
                process.exitCode = code ?? 1;
                resolve();
            });
        });
    }

    private static isNoiseLine(line: string): boolean {
        const plain = line.replace(RunE2e.ansiPattern, "");
        if (RunE2e.dbusErrorPattern.test(plain)) {
            return true;
        }

        return RunE2e.noisePrefixes.some((prefix) => {
            return plain.startsWith(prefix);
        });
    }

    private static filterStream(stream: NodeJS.ReadableStream | null, output: NodeJS.WritableStream): void {
        if (!stream) {
            return;
        }

        const decoder = new StringDecoder("utf8");
        let remainder = "";
        let skippingJsonBlock = false;

        const processLine = (line: string, withNewline: boolean): void => {
            const plain = line.replace(RunE2e.ansiPattern, "");
            if (skippingJsonBlock) {
                if (plain.trim() === "}") {
                    skippingJsonBlock = false;
                }

                return;
            }

            if (plain.startsWith("[RemoteAgentHostProtocol]") && plain.trimEnd().endsWith("{")) {
                skippingJsonBlock = true;

                return;
            }

            if (RunE2e.isNoiseLine(line)) {
                return;
            }

            output.write(withNewline ? line + "\n" : line);
        };

        stream.on("data", (chunk: Buffer | string) => {
            remainder += typeof chunk === "string" ? chunk : decoder.write(chunk);

            let index = remainder.indexOf("\n");
            while (index >= 0) {
                processLine(remainder.slice(0, index), true);
                remainder = remainder.slice(index + 1);
                index = remainder.indexOf("\n");
            }
        });

        stream.on("end", () => {
            remainder += decoder.end();
            if (remainder.length > 0) {
                processLine(remainder, false);
            }
        });
    }
}

void RunE2e.main().catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
});
