/*
 * Regressions for multi-texture bookkeeping: which texture is bound to which unit, and when textures are uploaded.
 * Tests marked `knownBug` assert the correct behaviour, so they fail until the renderer is fixed.
 */
const { forEachMode, expectPixel, colors } = require('./helpers');

const FRAMES = 3;

/* A rope drawn horizontally through y = 8, 16px tall, from x = start to start + 32. */
const ropePoints = [ 0, 8, 16, 24, 32 ];

/*
 * Rope binds its texture to unit 0 without updating PIXI.WebGLRenderer.textureArray. This passes today because
 * renderBatch always re-binds the batch texture, but it guards the stale-cache case.
 */
forEachMode('Rope between two sprites that share a texture', async ({ render }) =>
{
    const out = await render({
        width: 64,
        height: 16,
        frames: FRAMES,
        args: { points: ropePoints },
        scene: (game, T, args) =>
        {
            const keys = T.textures(game, 2, 16);

            // Not prioritized: in multi-texture mode every texture uses unit 0, which is also what Rope binds.
            game.add.sprite(0, 0, keys[0]);

            const points = args.points.map(function (x) { return new Phaser.Point(x, 8); });

            game.add.rope(16, 0, keys[1], null, points);
            game.add.sprite(48, 0, keys[0]);
        },
        probes: [ [ 8, 8 ], [ 32, 8 ], [ 56, 8 ] ]
    });

    expectPixel(out.pixels[0], colors.color(0), 'sprite before rope');
    expectPixel(out.pixels[1], colors.color(1), 'rope');
    expectPixel(out.pixels[2], colors.color(0), 'sprite after rope');
});

forEachMode('Rope with a prioritized texture', async ({ render }) =>
{
    const out = await render({
        width: 64,
        height: 16,
        frames: FRAMES,
        args: { points: ropePoints },
        scene: (game, T, args) =>
        {
            const keys = T.textures(game, 3, 16);

            T.prioritize(game, keys);

            game.add.sprite(0, 0, keys[0]);

            const points = args.points.map(function (x) { return new Phaser.Point(x, 8); });

            game.add.rope(16, 0, keys[1], null, points);
            game.add.sprite(48, 0, keys[2]);
        },
        probes: [ [ 8, 8 ], [ 32, 8 ], [ 56, 8 ] ]
    });

    expectPixel(out.pixels[0], colors.color(0), 'sprite before rope');
    expectPixel(out.pixels[1], colors.color(1), 'rope');
    expectPixel(out.pixels[2], colors.color(2), 'sprite after rope');
});

/* Textures that change after they have been uploaded (canvas source + baseTexture.dirty()). */
forEachMode('a dirty texture that is not first in its batch is re-uploaded', async ({ render }) =>
{
    const out = await render({
        width: 32,
        height: 16,
        frames: 1,
        scene: async (game, T) =>
        {
            const keys = T.textures(game, 2, 16);

            T.prioritize(game, keys);

            game.add.sprite(0, 0, keys[0]);
            game.add.sprite(16, 0, keys[1]);

            await T.renders(game, 3);

            const base = game.cache.getBaseTexture(keys[1]);
            const ctx = base.source.getContext('2d');

            ctx.fillStyle = 'rgb(10, 20, 250)';
            ctx.fillRect(0, 0, 16, 16);
            base.dirty();

            await T.renders(game, 2);
        },
        probes: [ [ 8, 8 ], [ 24, 8 ] ]
    });

    expectPixel(out.pixels[0], colors.color(0), 'unchanged texture');
    expectPixel(out.pixels[1], [ 10, 20, 250 ], 'texture changed after upload');
}, { knownBug: 'WebGLSpriteBatch#renderBatch only checks the first texture of each batch for _dirty (PRs #761 and #770)', bugModes: [ 'webgl-multi' ] });

forEachMode('a dirty texture that is first in its batch is re-uploaded', async ({ render }) =>
{
    const out = await render({
        width: 32,
        height: 16,
        frames: 1,
        scene: async (game, T) =>
        {
            const keys = T.textures(game, 2, 16);

            T.prioritize(game, keys);

            game.add.sprite(0, 0, keys[0]);
            game.add.sprite(16, 0, keys[1]);

            await T.renders(game, 3);

            const base = game.cache.getBaseTexture(keys[0]);
            const ctx = base.source.getContext('2d');

            ctx.fillStyle = 'rgb(10, 20, 250)';
            ctx.fillRect(0, 0, 16, 16);
            base.dirty();

            await T.renders(game, 2);
        },
        probes: [ [ 8, 8 ], [ 24, 8 ] ]
    });

    expectPixel(out.pixels[0], [ 10, 20, 250 ], 'texture changed after upload');
    expectPixel(out.pixels[1], colors.color(1), 'unchanged texture');
});

/* RenderTexture content shown through a sprite. */
forEachMode('a RenderTexture that is redrawn after first use', async ({ render }) =>
{
    const out = await render({
        width: 32,
        height: 16,
        frames: 1,
        scene: async (game, T) =>
        {
            const keys = T.textures(game, 2, 16);
            const rt = game.add.renderTexture(16, 16);

            T.prioritize(game, keys);

            const source = game.make.sprite(0, 0, keys[0]);

            rt.renderXY(source, 0, 0, true);
            game.add.sprite(0, 0, rt);
            game.add.sprite(16, 0, keys[1]);

            await T.renders(game, 3);

            rt.renderXY(game.make.sprite(0, 0, keys[1]), 0, 0, true);

            await T.renders(game, 2);
        },
        probes: [ [ 8, 8 ], [ 24, 8 ] ]
    });

    expectPixel(out.pixels[0], colors.color(1), 'RenderTexture after redraw');
    expectPixel(out.pixels[1], colors.color(1), 'sprite next to it');
}, { knownBug: 'RenderTexture drawn with multiTexture raises GL_INVALID_OPERATION and shows black (root cause not yet investigated; see issue #251)', bugModes: [ 'webgl-multi' ] });

forEachMode('a RenderTexture drawn before its first render', async ({ render }) =>
{
    const out = await render({
        width: 32,
        height: 16,
        frames: FRAMES,
        scene: (game, T) =>
        {
            const keys = T.textures(game, 2, 16);
            const rt = game.add.renderTexture(16, 16);

            T.prioritize(game, keys);

            rt.renderXY(game.make.sprite(0, 0, keys[0]), 0, 0, true);
            game.add.sprite(0, 0, rt);
            game.add.sprite(16, 0, keys[1]);
        },
        probes: [ [ 8, 8 ], [ 24, 8 ] ]
    });

    expectPixel(out.pixels[0], colors.color(0), 'RenderTexture');
    expectPixel(out.pixels[1], colors.color(1), 'sprite next to it');
}, { knownBug: 'RenderTexture drawn with multiTexture raises GL_INVALID_OPERATION and shows black (root cause not yet investigated; see issue #251)', bugModes: [ 'webgl-multi' ] });

/* Phaser.Utils.Debug draws through an Image whose BitmapData texture changes every time debug output is drawn. */
forEachMode('game.debug output is shown and refreshed', async ({ render }) =>
{
    const out = await render({
        width: 48,
        height: 16,
        frames: 1,
        gameConfig: { enableDebug: true },
        scene: async (game, T) =>
        {
            const keys = T.textures(game, 2, 16);
            let colour = 'rgb(255,0,0)';

            T.prioritize(game, keys);

            game.add.sprite(0, 0, keys[0]);
            game.add.sprite(16, 0, keys[1]);

            game.onPostRender.add(function ()
            {
                game.debug.geom(new Phaser.Rectangle(32, 0, 16, 16), colour);
            });

            await T.renders(game, 4);

            colour = 'rgb(0,255,0)';

            await T.renders(game, 4);
        },
        probes: [ [ 8, 8 ], [ 24, 8 ], [ 40, 8 ] ]
    });

    expectPixel(out.pixels[0], colors.color(0), 'sprite 0');
    expectPixel(out.pixels[1], colors.color(1), 'sprite 1');
    expectPixel(out.pixels[2], [ 0, 255, 0 ], 'debug rectangle');
}, { knownBug: 'game.debug image renders the wrong texture in multi-texture mode (https://github.com/phaserjs/phaser-ce/issues/231, #232)', bugModes: [ 'webgl-multi' ] });
