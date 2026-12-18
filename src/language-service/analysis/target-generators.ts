/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

interface ITargetGeneratorMetadata {
    readonly language: string;
    readonly languageSpecifiers: string[];
}

/** Target generators available to the language service without installing additional generator packages. */
const defaultTargetGenerators: ITargetGeneratorMetadata[] = [
    { language: "Cpp", languageSpecifiers: ["cpp", "c++"] },
    { language: "CSharp", languageSpecifiers: ["csharp", "c#", "cs"] },
    { language: "Dart", languageSpecifiers: ["dart"] },
    { language: "Go", languageSpecifiers: ["go", "golang"] },
    { language: "Java", languageSpecifiers: ["java"] },
    { language: "PHP", languageSpecifiers: ["php"] },
    { language: "Python3", languageSpecifiers: ["python3", "python", "py"] },
    { language: "Swift", languageSpecifiers: ["swift"] },
    { language: "TypeScript", languageSpecifiers: ["typescript", "ts"] },
];

/**
 * @param language The language option value of a grammar.
 *
 * @returns True if one of the default target generators supports the language.
 */
export const isDefaultTargetLanguage = (language: string): boolean => {
    const name = language.toLowerCase();

    return defaultTargetGenerators.some((generator) => {
        return generator.language.toLowerCase() === name
            || generator.languageSpecifiers.some((specifier) => {
                return specifier.toLowerCase() === name;
            });
    });
};

/** @returns The names of the languages supported by the default target generators. */
export const defaultTargetLanguageNames = (): string[] => {
    return defaultTargetGenerators.map((generator) => {
        return generator.language;
    });
};
