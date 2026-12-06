/* PIXI.WebGLRenderer#setTexturePriority and the texture units it assigns. */
const { forEachMode, expectPixel, expect, colors } = require('./helpers');

const FRAMES = 3;
const MULTI = { modes: [ 'webgl-multi' ] };

forEachMode('textures get units 1, 2, 3... and the call returns the keys', async ({ render }) =>
{
    const out = await render({
        width: 8,
        height: 8,
        frames: 1,
        scene: (game, T) =>
        {
            const keys = T.textures(game, 3, 8);
            const returned = game.renderer.setTexturePriority(keys);

            return {
                returned: returned,
                units: keys.map(function (k) { return game.cache.getBaseTexture(k).textureIndex; }),
                batched: game.renderer.currentBatchedTextures.slice()
            };
        }
    });

    expect(out.result.returned).toEqual([ 'tex0', 'tex1', 'tex2' ]);
    expect(out.result.units).toEqual([ 1, 2, 3 ]);
    expect(out.result.batched).toEqual([ 'tex0', 'tex1', 'tex2' ]);
}, MULTI);

forEachMode('units wrap around after maxTextures - 1 textures', async ({ render }) =>
{
    const out = await render({
        width: 8,
        height: 8,
        frames: 1,
        scene: (game, T) =>
        {
            const max = game.renderer.maxTextures;
            const keys = T.textures(game, max + 2, 4);

            game.renderer.setTexturePriority(keys);

            return {
                max: max,
                units: keys.map(function (k) { return game.cache.getBaseTexture(k).textureIndex; })
            };
        }
    });

    out.result.units.forEach(function (unit, j)
    {
        expect(unit, 'texture ' + j).toBe(1 + (j % (out.result.max - 1)));
        expect(unit).toBeLessThan(out.result.max);
    });
}, MULTI);

forEachMode('calling it again replaces the previous set', async ({ render }) =>
{
    const out = await render({
        width: 8,
        height: 8,
        frames: 1,
        scene: (game, T) =>
        {
            const keys = T.textures(game, 4, 8);
            const units = function () { return keys.map(function (k) { return game.cache.getBaseTexture(k).textureIndex; }); };

            game.renderer.setTexturePriority([ keys[0], keys[1] ]);

            const first = units();

            game.renderer.setTexturePriority([ keys[2], keys[3] ]);

            const second = units();

            game.renderer.setTexturePriority([]);

            return { first: first, second: second, cleared: units() };
        }
    });

    expect(out.result.first).toEqual([ 1, 2, 0, 0 ]);
    expect(out.result.second).toEqual([ 0, 0, 1, 2 ]);
    expect(out.result.cleared).toEqual([ 0, 0, 0, 0 ]);
}, MULTI);

forEachMode('an unknown key warns and is skipped', async ({ render }) =>
{
    const out = await render({
        width: 8,
        height: 8,
        frames: 1,
        scene: (game, T) =>
        {
            const keys = T.textures(game, 1, 8);

            return { returned: game.renderer.setTexturePriority([ 'missing', keys[0] ]), unit: game.cache.getBaseTexture(keys[0]).textureIndex };
        }
    });

    // The harness records console arguments unformatted: 'There is no image "%s" in the image cache. missing'.
    expect(out.warnings.join('\n')).toMatch(/There is no image "%s" in the image cache\. missing/);
    expect(out.result.returned).toEqual([ 'tex0' ]);
    expect(out.result.unit, 'the unit is taken from the key position, so it may skip a number').toBeGreaterThan(0);
}, MULTI);

forEachMode('changing the priority set while running keeps every sprite correct', async ({ render }) =>
{
    const out = await render({
        width: 48,
        height: 16,
        frames: 1,
        scene: async (game, T) =>
        {
            const keys = T.textures(game, 3, 16);

            game.renderer.setTexturePriority([ keys[0], keys[1], keys[2] ]);

            game.add.sprite(0, 0, keys[0]);
            game.add.sprite(16, 0, keys[1]);
            game.add.sprite(32, 0, keys[2]);

            await T.renders(game, 3);

            game.renderer.setTexturePriority([ keys[2], keys[0], keys[1] ]);

            await T.renders(game, 3);

            game.renderer.setTexturePriority([ keys[1] ]);

            await T.renders(game, 3);
        },
        probes: [ [ 8, 8 ], [ 24, 8 ], [ 40, 8 ] ]
    });

    expectPixel(out.pixels[0], colors.color(0), 'sprite 0');
    expectPixel(out.pixels[1], colors.color(1), 'sprite 1');
    expectPixel(out.pixels[2], colors.color(2), 'sprite 2');
}, MULTI);

forEachMode('prioritized and unprioritized textures in the same frame', async ({ render }) =>
{
    const out = await render({
        width: 64,
        height: 16,
        frames: FRAMES,
        scene: (game, T) =>
        {
            const keys = T.textures(game, 4, 16);

            // keys[2] and keys[3] stay on unit 0.
            game.renderer.setTexturePriority([ keys[0], keys[1] ]);

            game.add.sprite(0, 0, keys[2]);
            game.add.sprite(16, 0, keys[0]);
            game.add.sprite(32, 0, keys[3]);
            game.add.sprite(48, 0, keys[1]);
        },
        probes: [ [ 8, 8 ], [ 24, 8 ], [ 40, 8 ], [ 56, 8 ] ]
    });

    expectPixel(out.pixels[0], colors.color(2), 'unprioritized sprite 2');
    expectPixel(out.pixels[1], colors.color(0), 'prioritized sprite 0');
    expectPixel(out.pixels[2], colors.color(3), 'unprioritized sprite 3');
    expectPixel(out.pixels[3], colors.color(1), 'prioritized sprite 1');
}, MULTI);

forEachMode('without multiTexture setTexturePriority warns and changes nothing', async ({ render }) =>
{
    const out = await render({
        width: 32,
        height: 16,
        frames: FRAMES,
        scene: (game, T) =>
        {
            const keys = T.textures(game, 2, 16);
            const returned = game.renderer.setTexturePriority(keys);

            game.add.sprite(0, 0, keys[0]);
            game.add.sprite(16, 0, keys[1]);

            return { returned: returned === undefined ? null : returned, units: keys.map(function (k) { return game.cache.getBaseTexture(k).textureIndex; }) };
        },
        probes: [ [ 8, 8 ], [ 24, 8 ], [ 31, 15 ] ]
    });

    expect(out.warnings.join('\n')).toContain('Multi Texture support hasn\'t been enabled');
    expect(out.result.returned).toBeNull();
    expect(out.result.units).toEqual([ 0, 0 ]);
    expectPixel(out.pixels[0], colors.color(0), 'sprite 0');
    expectPixel(out.pixels[1], colors.color(1), 'sprite 1');
    expectPixel(out.pixels[2], colors.color(1), 'last pixel of sprite 1');
}, { modes: [ 'webgl' ] });
