/* eslint-env node */
const { defineConfig } = require('@playwright/test');

const port = 8123;

module.exports = defineConfig({
    testDir: 'tests/render',
    testMatch: '**/*.spec.js',
    fullyParallel: true,
    forbidOnly: !!process.env.CI,
    timeout: 20000,
    expect: { timeout: 5000 },
    reporter: 'list',
    use: {
        baseURL: 'http://127.0.0.1:' + port,
        browserName: 'chromium',
        headless: true,
        viewport: { width: 800, height: 600 },
        launchOptions: {
            // Software WebGL so the tests don't depend on a GPU.
            args: [ '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist' ]
        }
    },
    webServer: {
        command: 'node tests/render/server.js ' + port,
        url: 'http://127.0.0.1:' + port + '/tests/render/harness.html',
        reuseExistingServer: !process.env.CI,
        timeout: 10000
    }
});
