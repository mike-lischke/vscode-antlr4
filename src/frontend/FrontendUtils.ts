/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import * as crypto from "crypto";
import * as fs from "fs-extra";
import * as path from "path";

import { commands, ExtensionContext, ProviderResult, TextDocument, Uri, Webview, window } from "vscode";

import { GrammarType, IRange, IAntlrLanguageService } from "../language-service/api/index.js";
import { Log } from "../backend/Log.js";

export interface IRangeHolder {
    range?: IRange;
}

export class FrontendUtils {

    /**
     * Returns the absolute path to a file located in our misc folder.
     *
     * @param file The base file name.
     * @param context The context of this extension to get its path regardless where it is installed.
     * @param webview When given format the path for use in this webview.
     *
     * @returns The computed path.
     */
    public static getMiscPath(file: string, context: ExtensionContext, webview?: Webview): string {
        if (webview) {
            const uri = Uri.file(context.asAbsolutePath(path.join("misc", file)));

            return webview.asWebviewUri(uri).toString();
        }

        return context.asAbsolutePath(path.join("misc", file));
    }

    /**
     * Returns the absolute path to a file located in our out folder.
     *
     * @param file The base file name.
     * @param context The context of this extension to get its path regardless where it is installed.
     * @param webview When given format the path for use in this webview.
     *
     * @returns The computed path.
     */
    public static getOutPath(file: string, context: ExtensionContext, webview?: Webview): string {
        if (webview) {
            const uri = Uri.file(context.asAbsolutePath(path.join("out", file)));

            return webview.asWebviewUri(uri).toString();
        }

        return context.asAbsolutePath(path.join("out", file));
    }

    /**
     * Returns the absolute path to a file located in the node_modules folder.
     *
     * @param webview The webview for which to create the path.
     * @param file The base file name.
     * @param context The context of this extension to get its path regardless where it is installed.
     *
     * @returns The computed path.
     */
    public static getNodeModulesPath(webview: Webview, file: string, context: ExtensionContext): string {
        const path = Uri.joinPath(context.extensionUri, "node_modules", file);

        return webview.asWebviewUri(path).toString();
    }

    public static deleteFolderRecursive(target: string): void {
        Log.debug(`Deleting folder ${target}`);

        if (fs.existsSync(target)) {
            const files = fs.readdirSync(target);
            files.forEach((file) => {
                const curPath = path.join(target, file);
                if (fs.lstatSync(curPath).isDirectory()) {
                    FrontendUtils.deleteFolderRecursive(curPath);
                } else {
                    fs.unlinkSync(curPath);
                }
            });
            fs.rmdirSync(target);
        }
    }

    public static hashForPath(dataPath: string): string {
        return crypto.createHash("md5").update(dataPath).digest("hex");
    }

    /**
     * Reads the content of the file with the given name and returns it as a string.
     * The file is expected to be in UTF-8 encoding.
     *
     * @param fileName The name of the file to read.
     *
     * @returns The content of the file as a string.
     */
    public static readFile = (fileName: string): string => {
        return fs.readFileSync(fileName, "utf8");
    };

    /**
     * Copies all given files to the specified target folder if they don't already exist there
     * or are older than the source files.
     *
     * @param files A list of paths for files to be copied.
     * @param targetPath The target path of the copy operation.
     */
    public static copyFilesIfNewer(files: string[], targetPath: string): void {
        try {
            Log.debug(`Copying ${files.length} files to ${targetPath}`);
            fs.ensureDirSync(targetPath);
        } catch (error) {
            void window.showErrorMessage(`Could not create target folder '${targetPath}'. ${String(error)}`);
        }

        for (const file of files) {
            try {
                let canCopy = true;
                const targetFile = path.join(targetPath, path.basename(file));
                if (fs.existsSync(targetFile)) {
                    const sourceStat = fs.statSync(file);
                    const targetStat = fs.statSync(targetFile);
                    canCopy = targetStat.mtime < sourceStat.mtime;
                }

                if (canCopy) {
                    void fs.copy(file, targetFile, { overwrite: true });
                }
            } catch (error) {
                void window.showErrorMessage(`Could not copy file '${file}'. ${String(error)}`);
            }
        }
    }

    /**
     * Writes the given data to the given file. If the file already exists it is overwritten.
     * If an error occurs a message is shown to the user.
     *
     * @param fileName A default file name the user can change, if wanted.
     * @param data The data to write.
     */
    public static async exportData(fileName: string, data: string): Promise<void> {
        await fs.writeFile(fileName, data);
    }

    /**
     * Asks the user for a file to store the given data in. Checks if the file already exists and ask for permission to
     * overwrite it, if so. Also copies a number extra files to the target folder.
     *
     * @param fileName A default file name the user can change, if wanted.
     * @param filters The file type filter as used in showSaveDialog.
     * @param data The data to write.
     * @param extraFiles Files to copy to the target folder (e.g. css).
     *
     * @returns The URI of the written file, or undefined when the dialog was cancelled or writing failed.
     */
    public static async exportDataWithConfirmation(fileName: string, filters: Record<string, string[]>,
        data: string, extraFiles: string[]): Promise<Uri | undefined> {
        const uri = await window.showSaveDialog({
            defaultUri: Uri.file(fileName),
            filters,
        });
        if (!uri) {
            return undefined;
        }

        const value = uri.fsPath;
        try {
            await fs.writeFile(value, data);
        } catch (error) {
            void window.showErrorMessage("Could not write to file: " + value + ": " + String(error));

            return undefined;
        }

        this.copyFilesIfNewer(extraFiles, path.dirname(value));
        void window.showInformationMessage("Diagram successfully written to file '" + value + "'.");

        return uri;
    }

    /**
     * Given a list of objects which must have a `range` member, finds the entry which covers the given caret position
     * and returns that (or undefined if not found).
     *
     * @param list The list to search through.
     * @param character The character position in the target line (0-based).
     * @param line The line to search for (0-based).
     *
     * @returns The list entry at the given position or undefined if nothing could be found.
     */
    public static findInListFromPosition<T extends IRangeHolder>(list: T[], character: number,
        line: number): T | undefined {
        for (const entry of list) {
            if (!entry.range) {
                continue;
            }

            const start = entry.range.start;
            const stop = entry.range.end;
            let matched = start.line <= line && stop.line >= line;
            if (matched && start.line === line && character < start.character) {
                matched = false;
            }
            if (matched && stop.line === line && character >= stop.character) {
                matched = false;
            }
            if (matched) {
                return entry;
            }
        }

        return undefined;
    }

    /**
     * Dynamically switches a vscode context on or off. Such a context is used to enable/disable vscode commands,
     * menus, views and others.
     *
     * @param key The name of the context value to switch.
     * @param enable True or false to enabled/disable.
     *
     * @returns The result returned from the command execution.
     */
    public static switchVsCodeContext(key: string, enable: boolean): ProviderResult<unknown> {
        return commands.executeCommand("setContext", key, enable);
    }

    /**
     * Checks if the given document is actually a grammar file.
     *
     * @param document The document to check.
     *
     * @returns True if this is indeed a grammar file.
     */
    public static isGrammarFile(document?: TextDocument): boolean {
        return document
            ? ((document.languageId === "antlr" || document.languageId === "antlr-legacy")
                && document.uri.scheme === "file")
            : false;
    }

    /**
     * Enables/disables certain VS Code contexts depending on which file is currently active.
     *
     * @param service The language service for details.
     * @param document The source for the updates.
     */
    public static async updateVsCodeContext(service: IAntlrLanguageService,
        document: TextDocument | undefined): Promise<void> {
        if (document && FrontendUtils.isGrammarFile(document)) {
            const info = await service.getGrammarInfo(document.uri.toString());
            void FrontendUtils.switchVsCodeContext("antlr4.isLexer", info.type === GrammarType.Lexer);
            void FrontendUtils.switchVsCodeContext("antlr4.isParser", info.type === GrammarType.Parser);
            void FrontendUtils.switchVsCodeContext("antlr4.isCombined", info.type === GrammarType.Combined);

            void FrontendUtils.switchVsCodeContext("antlr4.hasImports", info.imports.length > 0);
        }
    }

}
