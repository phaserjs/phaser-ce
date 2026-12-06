/* eslint-env browser */
/* global Phaser */
/*
 * Browser-side harness. A spec calls `RenderTest.run(options)` through
 * `page.evaluate()`; see helpers.js for the Node-side wrapper.
 *
 * options:
 *   mode      'webgl' | 'webgl-multi'
 *   width, height   canvas size in pixels (resolution is 1)
 *   gameConfig      extra Phaser.Game config (e.g. { enableDebug: true })
 *   preload   source of `function (game, T, args)` run in the state's preload
 *   scene     source of `function (game, T, args)` run in the state's create; may return a promise.
 *             Its (JSON-serializable) return value is passed back as `result`.
 *   args      JSON data passed to preload and scene
 *   probes    [ [ x, y ], ... ] canvas pixels (origin top-left) to read as RGBA
 *   frames    number of renders to wait for after the scene settles (default 1)
 *
 * Pixels are read with gl.readPixels inside onPostRender, so
 * preserveDrawingBuffer is not needed.
 */
window.RenderTest = (function ()
{
    const colors = window.RenderColors;

    const T = {
        color: colors.color,

        /* Add a width x height canvas texture filled with colors.color(index) to the cache under `key` and return `key`. */
        texture: function (game, key, index, width, height)
        {
            const canvas = document.createElement('canvas');

            canvas.width = width || 16;
            canvas.height = height || 16;

            const ctx = canvas.getContext('2d');

            ctx.fillStyle = colors.css(colors.color(index));
            ctx.fillRect(0, 0, canvas.width, canvas.height);

            game.cache.addImage(key, null, canvas);

            return key;
        },

        /* Add `count` textures 'tex0'... (colors.color(i), size x size) and return their keys. */
        textures: function (game, count, size, prefix)
        {
            const keys = [];

            for (let i = 0; i < count; i++)
            {
                keys.push(T.texture(game, (prefix || 'tex') + i, i, size, size));
            }

            return keys;
        },

        /*
         * Add a width x height canvas texture to the cache under `key` and return `key`. The left half is
         * colors.color(left) and the right half colors.color(right). With `vertical`, the top and bottom halves.
         */
        halves: function (game, key, left, right, width, height, vertical)
        {
            const canvas = document.createElement('canvas');

            canvas.width = width;
            canvas.height = height;

            const ctx = canvas.getContext('2d');
            const halfW = vertical ? width : width / 2;
            const halfH = vertical ? height / 2 : height;

            ctx.fillStyle = colors.css(colors.color(left));
            ctx.fillRect(0, 0, halfW, halfH);
            ctx.fillStyle = colors.css(colors.color(right));
            ctx.fillRect(vertical ? 0 : halfW, vertical ? halfH : 0, halfW, halfH);

            game.cache.addImage(key, null, canvas);

            return key;
        },

        /* In multi-texture mode, give `keys` their own texture units. Does nothing otherwise. */
        prioritize: function (game, keys)
        {
            if (game.multiTexture)
            {
                game.renderer.setTexturePriority(keys);
            }
        },

        /* Resolve after `n` more renders. */
        renders: function (game, n)
        {
            return new Promise(function (resolve)
            {
                const target = game.renderCount + n;

                game.onPostRender.add(function onPostRender ()
                {
                    if (game.renderCount >= target)
                    {
                        game.onPostRender.remove(onPostRender);
                        resolve();
                    }
                });
            });
        }
    };

    function toFunction (source)
    {
        return source ? new Function('return (' + source + ');')() : null; // eslint-disable-line no-new-func
    }

    function format (args)
    {
        return Array.prototype.map.call(args, String).join(' ');
    }

    function run (options)
    {
        const warnings = [];
        const consoleWarn = console.warn;
        const consoleError = console.error;

        console.warn = function ()
        {
            warnings.push('warn: ' + format(arguments));
            consoleWarn.apply(console, arguments);
        };
        console.error = function ()
        {
            warnings.push('error: ' + format(arguments));
            consoleError.apply(console, arguments);
        };

        const restore = function ()
        {
            console.warn = consoleWarn;
            console.error = consoleError;
        };

        const preload = toFunction(options.preload);
        const scene = toFunction(options.scene);
        const args = options.args;
        const frames = options.frames || 1;
        const probes = options.probes || [];

        return new Promise(function (resolve, reject)
        {
            const fail = function (error)
            {
                restore();
                reject(error);
            };

            window.addEventListener('error', function (event) { fail(event.error || event.message); });

            const config = Object.assign({
                width: options.width || 64,
                height: options.height || 64,
                renderer: options.mode === 'webgl-multi' ? Phaser.WEBGL_MULTI : Phaser.WEBGL,
                parent: 'game',
                antialias: false,
                enableDebug: false,
                disableVisibilityChange: true,
                keyboard: false,
                mouse: false,
                touch: false,
                mspointer: false,
                pointerLock: false,
                backgroundColor: 0
            }, options.gameConfig);

            config.state = {
                preload: preload ? function () { preload(this.game, T, args); } : undefined,
                create: function ()
                {
                    const game = this.game;
                    let result;

                    try
                    {
                        result = scene ? scene(game, T, args) : undefined;
                    }
                    catch (e)
                    {
                        fail(e);

                        return;
                    }

                    Promise.resolve(result).then(function (value)
                    {
                        // Count renders from the moment the scene settles (a scene may change things inside its own render callbacks).
                        const target = game.renderCount + frames;

                        game.onPostRender.add(function onPostRender ()
                        {
                            if (game.renderCount < target)
                            {
                                return;
                            }

                            game.onPostRender.remove(onPostRender);

                            try
                            {
                                const gl = game.renderer.gl;
                                const height = gl.drawingBufferHeight;
                                const buffer = new Uint8Array(4);
                                const pixels = probes.map(function (p)
                                {
                                    gl.readPixels(p[0], height - 1 - p[1], 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, buffer);

                                    return Array.from(buffer);
                                });
                                const info = {
                                    maxTextures: game.renderer.maxTextures,
                                    multiTexture: game.multiTexture,
                                    glError: gl.getError(),
                                    renderCount: game.renderCount
                                };

                                restore();
                                resolve({
                                    pixels: pixels,
                                    info: info,
                                    warnings: warnings,
                                    result: value === undefined ? null : JSON.parse(JSON.stringify(value))
                                });
                            }
                            catch (e)
                            {
                                fail(e);
                            }
                        });
                    }).catch(fail);
                }
            };

            try
            {
                const game = new Phaser.Game(config);

                window.game = game;
            }
            catch (e)
            {
                fail(e);
            }
        });
    }

    return { run: run, T: T };
}());
