import { defineConfig } from 'vitest/config';

export default defineConfig({
    test: {
        environment: 'node',
        include: ['tests/**/*.test.js'],
        hookTimeout: 300_000,
        testTimeout: 15_000,
    },
});
