/*
 * Copyright (c) Mike Lischke. All rights reserved.
 * Licensed under the MIT License. See License.txt in the project root for license information.
 */

export const applyHtmlTemplate = (template: string, values: Record<string, string>): string => {
    return template.replaceAll(/__([A-Za-z][A-Za-z0-9]*)__/g, (placeholder, key: string) => {
        if (Object.hasOwn(values, key)) {
            return values[key];
        }

        return placeholder;
    });
};
