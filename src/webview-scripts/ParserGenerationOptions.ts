/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

import type { IParserGenerationSettings } from "./types.js";

export const defaultParserGenerationSettings: IParserGenerationSettings = {
    outputDir: "",
    importDir: "",
    package: "",
    language: "",
    listeners: true,
    visitors: false,
};

/**
 * Normalizes parser generation settings from the webview or workspace state, filling in defaults for missing or
 * invalid values.
 *
 * @param raw The raw settings sent by the webview or loaded from workspace state.
 * @param defaults The values to use for missing or invalid settings.
 *
 * @returns The normalized settings.
 */
export const normalizeParserGenerationSettings = (raw: unknown,
    defaults: IParserGenerationSettings = defaultParserGenerationSettings): IParserGenerationSettings => {
    const input = raw !== null && typeof raw === "object" && !Array.isArray(raw)
        ? raw as Record<string, unknown>
        : {};

    return {
        outputDir: typeof input.outputDir === "string" ? input.outputDir : defaults.outputDir,
        importDir: typeof input.importDir === "string" ? input.importDir : defaults.importDir,
        package: typeof input.package === "string" ? input.package : defaults.package,
        language: typeof input.language === "string" ? input.language : defaults.language,
        listeners: typeof input.listeners === "boolean" ? input.listeners : defaults.listeners,
        visitors: typeof input.visitors === "boolean" ? input.visitors : defaults.visitors,
    };
};

/**
 * Compares two parser generation settings for equality.
 *
 * @param lhs The first settings object.
 * @param rhs The second settings object.
 *
 * @returns True if all settings are equal.
 */
export const parserGenerationSettingsEqual = (lhs: IParserGenerationSettings,
    rhs: IParserGenerationSettings): boolean => {
    return lhs.outputDir === rhs.outputDir
        && lhs.importDir === rhs.importDir
        && lhs.package === rhs.package
        && lhs.language === rhs.language
        && lhs.listeners === rhs.listeners
        && lhs.visitors === rhs.visitors;
};

/**
 * Builds the target language options for the parser generation view. The empty value means "from grammar".
 *
 * @param languages The target languages supported by the extension.
 * @param selected The currently selected language, which is kept even when the extension does not list it.
 *
 * @returns The option values including the default entry.
 */
export const parserGenerationLanguageValues = (languages: string[], selected: string): string[] => {
    const values = [""];
    for (const language of languages) {
        values.push(language);
    }

    if (selected.length > 0 && !languages.includes(selected)) {
        values.push(selected);
    }

    return values;
};
