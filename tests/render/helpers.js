/* eslint-env node */
/*
 * Node-side helpers for the rendering specs.
 *
 * Scenes are plain functions `(game, T, args) => ...` that run inside the page, so they must be
 * self-contained: no references to variables outside the function. Pass data in with `args`.
 */
const { test, expect } = require('@playwright/test');
const colors = require('./colors');

const MODES = [ 'webgl', 'webgl-multi' ];

/*
 * Run one scene in a fresh page and return { pixels, info, warnings, result, browserMessages }.
 * `warnings` are console.warn/error calls made by scripts; `browserMessages` are the console warnings and errors the
 * browser itself reported (for example WebGL "RENDER WARNING"s), as strings.
 */
async function render (page, options)
{
    const pageErrors = [];
    const browserMessages = [];

    page.on('pageerror', function (error) { pageErrors.push(error.message); });
    page.on('console', function (message)
    {
        if (message.type() === 'warning' || message.type() === 'error')
        {
            browserMessages.push(message.text());
        }
    });

    await page.goto('/tests/render/harness.html');

    const payload = Object.assign({}, options, {
        scene: options.scene ? options.scene.toString() : undefined,
        preload: options.preload ? options.preload.toString() : undefined
    });
    const output = await page.evaluate(function (o) { return window.RenderTest.run(o); }, payload);

    expect(pageErrors, 'page errors').toEqual([]);

    if (!options.allowGLError)
    {
        expect(output.info.glError, 'gl.getError()').toBe(0);
    }

    output.browserMessages = browserMessages;

    return output;
}

/*
 * Define one test per renderer mode. `fn` gets `{ page, mode, render }`; `render(options)` already knows the mode.
 *
 * options.modes     restrict to these modes (default: all)
 * options.knownBug  string (issue URL / description). The test asserts the correct behaviour, so it fails until the
 *                   bug is fixed. This only attaches a `known bug` annotation (shown in the report) in the modes in
 *                   `options.bugModes` (default: all run modes). Remove `knownBug` once the bug is fixed.
 */
function forEachMode (title, fn, options)
{
    const opts = options || {};

    (opts.modes || MODES).forEach(function (mode)
    {
        test(title + ' [' + mode + ']', async function ({ page })
        {
            if (opts.knownBug && (!opts.bugModes || opts.bugModes.indexOf(mode) !== -1))
            {
                test.info().annotations.push({ type: 'known bug', description: opts.knownBug });
            }

            await fn({
                page: page,
                mode: mode,
                render: function (options) { return render(page, Object.assign({ mode: mode }, options)); }
            });
        });
    });
}

/* Assert that an RGBA pixel is `rgb` (array of 3) within `tolerance` per channel, fully opaque unless `alpha` is given. */
function expectPixel (pixel, rgb, label, tolerance, alpha)
{
    const tol = tolerance === undefined ? 3 : tolerance;
    const name = (label || 'pixel') + ' ' + JSON.stringify(pixel) + ' vs ' + JSON.stringify(rgb);

    for (let i = 0; i < 3; i++)
    {
        expect(Math.abs(pixel[i] - rgb[i]), name + ' channel ' + 'rgb'[i]).toBeLessThanOrEqual(tol);
    }

    expect(pixel[3], name + ' alpha').toBe(alpha === undefined ? 255 : alpha);
}

const BLACK = [ 0, 0, 0 ];

module.exports = { test, expect, colors, MODES, BLACK, render, forEachMode, expectPixel };
