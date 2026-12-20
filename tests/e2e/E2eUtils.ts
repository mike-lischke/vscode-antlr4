/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";

import * as vscode from "vscode";

/** Shared helpers for the extension host integration tests. */
export class E2eUtils {
    /**
     * Provides the directory of the fixture workspace that is opened by the test runner.
     *
     * @returns The absolute path of the fixture workspace.
     */
    public static fixtureDirectory(): string {
        const folder = vscode.workspace.workspaceFolders?.[0];
        assert.ok(folder, "Expected the E2E fixture workspace to be open");

        return folder.uri.fsPath;
    }

    /**
     * Resolves a path inside the fixture workspace.
     *
     * @param segments The path segments to join.
     *
     * @returns The absolute path inside the fixture workspace.
     */
    public static fixturePath(...segments: string[]): string {
        return path.join(E2eUtils.fixtureDirectory(), ...segments);
    }

    /**
     * Opens a grammar fixture in the editor and waits until it is language-associated.
     *
     * @param segments The fixture path segments.
     *
     * @returns The opened text document.
     */
    public static async openGrammar(...segments: string[]): Promise<vscode.TextDocument> {
        const document = await vscode.workspace.openTextDocument(vscode.Uri.file(E2eUtils.fixturePath(...segments)));
        assert.strictEqual(document.languageId, "antlr");
        await vscode.window.showTextDocument(document);

        return document;
    }

    /**
     * Writes a grammar file into the temporary fixture directory.
     *
     * @param grammarName The grammar name, also used as file name.
     * @param lines The lines of the grammar.
     *
     * @returns The absolute path of the created grammar file.
     */
    public static createGrammarFile(grammarName: string, lines: string[]): string {
        const directory = E2eUtils.fixturePath(".e2e-tmp");
        fs.mkdirSync(directory, { recursive: true });
        const filePath = path.join(directory, `${grammarName}.g4`);
        fs.writeFileSync(filePath, lines.join("\n"), "utf8");

        return filePath;
    }

    /**
     * Writes a grammar into the temporary fixture directory.
     *
     * @param grammarName The grammar name, also used as file name.
     * @param grammarOptions Optional lines inserted after the grammar declaration.
     *
     * @returns The absolute path of the created grammar file.
     */
    public static createTempGrammar(grammarName: string, grammarOptions: string[] = []): string {
        return E2eUtils.createGrammarFile(grammarName, [
            `grammar ${grammarName};`,
            "",
            ...grammarOptions,
            "start: ID;",
            "ID: [a-z]+;",
            "WS: [ \\t\\r\\n]+ -> skip;",
            "",
        ]);
    }

    /**
     * Opens a resource the same way the Explorer does and returns its document.
     *
     * @param uri The resource to open.
     *
     * @returns The opened text document.
     */
    public static async openResource(uri: vscode.Uri): Promise<vscode.TextDocument> {
        await vscode.commands.executeCommand("vscode.open", uri);
        const editor = vscode.window.activeTextEditor;
        assert.ok(editor, "Expected the opened resource to be active");

        return editor.document;
    }

    /**
     * Polls a value until the given condition is satisfied.
     *
     * @param description The operation being waited for.
     * @param read The function that reads the current value.
     * @param accept The condition that must be satisfied.
     * @param timeout The timeout in milliseconds.
     *
     * @returns The accepted value.
     */
    public static async waitFor<T>(description: string,
        read: () => T | undefined | Promise<T | undefined>,
        accept: (value: T) => boolean,
        timeout = 30000): Promise<T> {
        const deadline = Date.now() + timeout;
        while (Date.now() < deadline) {
            const value = await read();
            if (value !== undefined && accept(value)) {
                return value;
            }

            await new Promise<void>((resolve) => {
                setTimeout(resolve, 100);
            });
        }

        throw new Error(`Timed out waiting for ${description}.`);
    }

    /**
     * Waits until the diagnostics for a document satisfy the given condition.
     *
     * @param uri The document to check.
     * @param accept The condition that must be satisfied.
     *
     * @returns The accepted diagnostics.
     */
    public static waitForDiagnostics(uri: vscode.Uri,
        accept: (diagnostics: vscode.Diagnostic[]) => boolean): Promise<vscode.Diagnostic[]> {
        return E2eUtils.waitFor(`diagnostics for ${path.basename(uri.fsPath)}`, () => {
            return vscode.languages.getDiagnostics(uri);
        }, accept);
    }

    /**
     * Saves and closes a document.
     *
     * @param document The document to close.
     */
    public static async closeDocument(document: vscode.TextDocument): Promise<void> {
        if (document.isClosed) {
            return;
        }

        await vscode.window.showTextDocument(document);
        if (document.isDirty) {
            await document.save();
        }

        const tabs = vscode.window.tabGroups.all.flatMap((group) => {
            return group.tabs;
        }).filter((tab) => {
            return tab.input instanceof vscode.TabInputText
                && tab.input.uri.toString() === document.uri.toString();
        });
        if (tabs.length > 0) {
            await vscode.window.tabGroups.close(tabs);
        } else {
            await vscode.commands.executeCommand("workbench.action.closeActiveEditor");
        }
    }

    /**
     * Waits until a webview tab with the given label is open.
     *
     * @param label The expected tab label.
     *
     * @returns The open webview tab.
     */
    public static waitForWebviewTab(label: string): Promise<vscode.Tab> {
        return E2eUtils.waitFor(`webview tab ${label}`, () => {
            return vscode.window.tabGroups.all.flatMap((group) => {
                return group.tabs;
            }).find((candidate) => {
                return candidate.label === label && candidate.input instanceof vscode.TabInputWebview;
            });
        }, () => {
            return true;
        });
    }

    /** Closes all open webview tabs so panels do not leak between tests. */
    public static async closeWebviewTabs(): Promise<void> {
        const tabs = vscode.window.tabGroups.all.flatMap((group) => {
            return group.tabs;
        }).filter((tab) => {
            return tab.input instanceof vscode.TabInputWebview;
        });

        if (tabs.length > 0) {
            await vscode.window.tabGroups.close(tabs);
        }
    }

    /**
     * Extracts plain text from the contents of a hover.
     *
     * @param hover The hover to read.
     *
     * @returns The concatenated hover text.
     */
    public static hoverText(hover: vscode.Hover): string {
        return hover.contents.map((content) => {
            return typeof content === "string" ? content : content.value;
        }).join("\n");
    }

    /**
     * Removes a file or folder from the fixture workspace.
     *
     * @param segments The path segments to remove.
     */
    public static removeFixturePath(...segments: string[]): void {
        fs.rmSync(E2eUtils.fixturePath(...segments), { recursive: true, force: true });
    }
}
