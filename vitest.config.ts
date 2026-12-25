import { defineConfig } from "vitest/config";

export default defineConfig({
    test: {
        logHeapUsage: false,
        isolate: false,
        environment: "node",
        pool: "threads",
        include: ["tests/**/*.spec.ts"],
        testTimeout: 30000,
        coverage: {
            provider: "v8",
            reporter: ["json", "text", "clover", "html"],
            reportsDirectory: "coverage",
            include: ["src/**/*.ts"],
            exclude: ["src/tests/**", "src/generated/**", "**/node_modules/**"],
            thresholds: {
                statements: 54,
                branches: 49,
                functions: 43,
                lines: 54,
            },
        },
    },
});
