/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

export type LogLevel = "none" | "error" | "warn" | "info" | "debug";

export interface ILogChannel {
    appendLine(value: string): void;
    show(preserveFocus?: boolean): void;
}

const logLevels: Record<LogLevel, number> = {
    none: 0,
    error: 1,
    warn: 2,
    info: 3,
    debug: 4,
};

/** A typical logger class. */
export class Log {
    static #logLevel: LogLevel = "error";
    static #channel: ILogChannel | undefined;

    public static updateLogLevel(level: LogLevel): void {
        this.#logLevel = level;
    }

    public static setChannel(channel: ILogChannel): void {
        this.#channel = channel;
    }

    public static info(message: string): void {
        if (this.isEnabled("info")) {
            this.print(["[info] " + message], false);
        }
    }

    public static debug(message: string): void {
        if (this.isEnabled("debug")) {
            this.print(["[debug] " + message], false);
        }
    }

    public static warn(message: string): void {
        if (this.isEnabled("warn")) {
            this.print(["[warn] " + message], false);
        }
    }

    public static error(lines: unknown[] | string): void {
        if (!this.isEnabled("error")) {
            return;
        }

        if (typeof lines === "string") {
            Log.print([lines], true);
        } else {
            Log.print(lines, true);
        }
    }

    private static isEnabled(level: LogLevel): boolean {
        return logLevels[level] <= logLevels[Log.#logLevel];
    }

    private static print(lines: unknown[], revealOutput: boolean): void {
        const channel = this.#channel;
        if (!channel) {
            return;
        }

        lines.forEach((line) => {
            if (typeof line === "string") {
                channel.appendLine(line);
            } else if (line instanceof Error) {
                channel.appendLine(line.stack ?? line.message);
            } else {
                channel.appendLine(String(line));
            }
        });

        if (revealOutput) {
            channel.show(true);
        }
    }
}
