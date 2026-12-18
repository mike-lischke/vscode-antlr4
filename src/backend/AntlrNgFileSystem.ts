/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import * as fs from "fs";
import * as path from "path";

import type { IFileStats, IFileSystem } from "@antlr-ng/antlr-ng";

/**
 * File system adapter for the antlr-ng tool. The tool uses absolute, normalized, slash-separated paths internally,
 * while Node.js expects host paths (e.g. drive letters without a leading slash on Windows).
 */
export class AntlrNgFileSystem implements IFileSystem {
    private readonly fileOverrides = new Map<string, string>();

    public constructor(fileOverrides?: Map<string, string>) {
        if (fileOverrides) {
            for (const [fileName, content] of fileOverrides) {
                this.fileOverrides.set(this.toInternalPath(fileName), content);
            }
        }
    }

    public existsSync(fileName: string): boolean {
        return this.fileOverrides.has(this.toInternalPath(fileName)) || fs.existsSync(this.toHostPath(fileName));
    }

    public readFileSync(fileName: string): string {
        const content = this.fileOverrides.get(this.toInternalPath(fileName));
        if (content !== undefined) {
            return content;
        }

        return fs.readFileSync(this.toHostPath(fileName), "utf8");
    }

    public writeFileSync(fileName: string, content: string): void {
        fs.writeFileSync(this.toHostPath(fileName), content, "utf8");
    }

    public mkdirSync(fileName: string, options?: { recursive?: boolean; }): void {
        fs.mkdirSync(this.toHostPath(fileName), { recursive: options?.recursive ?? false });
    }

    public readdirSync(directory: string): string[] {
        return fs.readdirSync(this.toHostPath(directory));
    }

    public statSync(fileName: string): IFileStats {
        return fs.statSync(this.toHostPath(fileName));
    }

    public rmSync(fileName: string, options?: { recursive?: boolean; force?: boolean; }): void {
        fs.rmSync(this.toHostPath(fileName), options);
    }

    public realpathSync(fileName: string): string {
        return this.toInternalPath(fs.realpathSync(this.toHostPath(fileName)));
    }

    private toHostPath(fileName: string): string {
        const internalPath = this.toInternalPath(fileName);

        return /^\/[a-zA-Z]:\//.test(internalPath) ? internalPath.substring(1) : internalPath;
    }

    private toInternalPath(fileName: string): string {
        let normalized = fileName.replaceAll("\\", "/");
        if (!normalized.startsWith("/") && !/^[a-zA-Z]:\//.test(normalized)) {
            normalized = path.resolve(fileName).replaceAll("\\", "/");
        }

        if (/^[a-zA-Z]:\//.test(normalized)) {
            normalized = `/${normalized}`;
        }

        let prefix = "";
        if (normalized.startsWith("//") && !normalized.startsWith("///")) {
            prefix = "//";
            normalized = normalized.substring(2);
        }

        const segments: string[] = [];
        for (const segment of normalized.split("/")) {
            if (segment.length === 0 || segment === ".") {
                continue;
            }

            if (segment === "..") {
                segments.pop();
                continue;
            }

            segments.push(segment);
        }

        return `${prefix}/${segments.join("/")}`;
    }
}
