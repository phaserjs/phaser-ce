/*
 * Reproductions of reported GitHub issues, reduced to the rendering behaviour. The original reports are vague
 * (and mostly link to CodePens), so each test covers one plausible reading of an issue.
 *
 *   #211  filters + setTexturePriority make batched textures invisible
 *   #226  WebGL warning after destroying a TileSprite that uses setTexturePriority (Chrome only; not reproduced here)
 *   #230  odd filter / shader behaviour with multiTexture
 *   #251  several RenderTextures with the same source draw only the first / raise a WebGL error
 *   #691  filters not rendering (or corrupting the batch) with multiTexture
 */
const { forEachMode, expectPixel, expect, colors } = require('./helpers');

const FRAMES = 3;

const GITHUB = 'https://github.com/phaserjs/phaser-ce/issues/';

/* Browser console messages that report a rendering problem. (Chrome also logs "GPU stall due to ReadPixels" for our own pixel reads.) */
function glProblems (messages)
{
    return messages.filter(function (m) { return (/RENDER WARNING|INVALID_|no texture bound|feedback loop|context lost/i).test(m); });
}

/* Samples the texture unchanged. */
const identitySource = [
    'precision mediump float;',
    'varying vec2 vTextureCoord;',
    'uniform sampler2D uSampler;',
    'void main(void) {',
    '    gl_FragColor = texture2D(uSampler, vTextureCoord);',
    '}'
];

/* Ignores the texture. */
const greenSource = [
    'precision mediump float;',
    'void main(void) {',
    '    gl_FragColor = vec4(0.0, 1.0, 0.0, 1.0);',
    '}'
];

/* --- #211 ---------------------------------------------------------------------------------------------------- */

forEachMode('#211: a filtered sprite does not hide sprites with prioritized textures', async ({ render }) =>
{
    const out = await render({
        width: 64,
        height: 16,
        frames: FRAMES,
        args: { source: identitySource },
        scene: (game, T, args) =>
        {
            const keys = T.textures(game, 4, 16);

            T.prioritize(game, keys);

            game.add.sprite(0, 0, keys[0]);
            game.add.sprite(16, 0, keys[1]);
            game.add.sprite(32, 0, keys[2]).filters = [ new Phaser.Filter(game, null, args.source) ];
            game.add.sprite(48, 0, keys[3]);
        },
        probes: [ [ 8, 8 ], [ 24, 8 ], [ 40, 8 ], [ 56, 8 ] ]
    });

    expectPixel(out.pixels[0], colors.color(0), 'first sprite');
    expectPixel(out.pixels[1], colors.color(1), 'second sprite');
    expectPixel(out.pixels[2], colors.color(2), 'filtered sprite');
    expectPixel(out.pixels[3], colors.color(3), 'last sprite');
}, { knownBug: GITHUB + '211 (Phaser.Filter fails when multiTexture is on)', bugModes: [ 'webgl-multi' ] });

forEachMode('#211: sprites drawn before a filtered sprite keep their prioritized texture', async ({ render }) =>
{
    const out = await render({
        width: 48,
        height: 16,
        frames: FRAMES,
        args: { source: identitySource },
        scene: (game, T, args) =>
        {
            const keys = T.textures(game, 3, 16);

            T.prioritize(game, keys);

            // The batch holds three prioritized textures when the filtered sprite flushes it.
            game.add.sprite(0, 0, keys[0]);
            game.add.sprite(16, 0, keys[1]);

            const filtered = game.add.sprite(32, 0, keys[2]);

            filtered.filters = [ new Phaser.Filter(game, null, args.source) ];
        },
        probes: [ [ 8, 8 ], [ 24, 8 ], [ 40, 8 ] ]
    });

    expectPixel(out.pixels[0], colors.color(0), 'first sprite');
    expectPixel(out.pixels[1], colors.color(1), 'second sprite');
    expectPixel(out.pixels[2], colors.color(2), 'filtered sprite');
}, { knownBug: GITHUB + '211 (Phaser.Filter fails when multiTexture is on)', bugModes: [ 'webgl-multi' ] });

/* --- #226 ---------------------------------------------------------------------------------------------------- */

forEachMode('#226: destroying a TileSprite with a prioritized texture raises no WebGL warning', async ({ render }) =>
{
    const out = await render({
        width: 48,
        height: 16,
        frames: 1,
        scene: async (game, T) =>
        {
            const keys = T.textures(game, 3, 16);

            T.prioritize(game, keys);

            game.add.sprite(0, 0, keys[0]);

            const tile = game.add.tileSprite(16, 0, 16, 16, keys[1]);

            game.add.sprite(32, 0, keys[2]);

            await T.renders(game, 2);

            tile.destroy();

            await T.renders(game, 4);
        },
        probes: [ [ 8, 8 ], [ 24, 8 ], [ 40, 8 ] ]
    });

    expectPixel(out.pixels[0], colors.color(0), 'sprite before the destroyed TileSprite');
    expectPixel(out.pixels[1], [ 0, 0, 0 ], 'where the TileSprite was');
    expectPixel(out.pixels[2], colors.color(2), 'sprite after the destroyed TileSprite');

    expect(glProblems(out.browserMessages), 'browser WebGL warnings').toEqual([]);
});

forEachMode('#226: destroying a sprite with a prioritized texture raises no WebGL warning', async ({ render }) =>
{
    const out = await render({
        width: 48,
        height: 16,
        frames: 1,
        scene: async (game, T) =>
        {
            const keys = T.textures(game, 3, 16);

            T.prioritize(game, keys);

            game.add.sprite(0, 0, keys[0]);

            const sprite = game.add.sprite(16, 0, keys[1]);

            game.add.sprite(32, 0, keys[2]);

            await T.renders(game, 2);

            sprite.destroy();

            await T.renders(game, 4);
        },
        probes: [ [ 8, 8 ], [ 24, 8 ], [ 40, 8 ] ]
    });

    expectPixel(out.pixels[0], colors.color(0), 'sprite before the destroyed sprite');
    expectPixel(out.pixels[1], [ 0, 0, 0 ], 'where the sprite was');
    expectPixel(out.pixels[2], colors.color(2), 'sprite after the destroyed sprite');

    expect(glProblems(out.browserMessages), 'browser WebGL warnings').toEqual([]);
});

/* --- #230 ---------------------------------------------------------------------------------------------------- */

forEachMode('#230: sprite.shader replaces the output of a sprite', async ({ render }) =>
{
    const out = await render({
        width: 16,
        height: 16,
        frames: FRAMES,
        args: { source: greenSource },
        scene: (game, T, args) =>
        {
            const keys = T.textures(game, 1, 16);

            game.add.sprite(0, 0, keys[0]).shader = new Phaser.Filter(game, null, args.source);
        },
        probes: [ [ 8, 8 ] ]
    });

    expectPixel(out.pixels[0], [ 0, 255, 0 ], 'sprite with a shader');
}, { knownBug: GITHUB + '230 (sprite.shader has no effect when multiTexture is on)', bugModes: [ 'webgl-multi' ] });

forEachMode('#230: a sprite without a texture can be drawn by a shader', async ({ render }) =>
{
    const out = await render({
        width: 16,
        height: 16,
        frames: FRAMES,
        args: { source: greenSource },
        scene: (game, T, args) =>
        {
            const sprite = game.add.sprite(0, 0);

            sprite.shader = new Phaser.Filter(game, null, args.source);
        },
        probes: [ [ 8, 8 ] ]
    });

    expectPixel(out.pixels[0], [ 0, 255, 0 ], 'texture-less sprite with a shader');
}, { knownBug: GITHUB + '230 (sprite.shader has no effect when multiTexture is on)', bugModes: [ 'webgl-multi' ] });

forEachMode('#230: a filtered sprite does not break a sprite with the same texture', async ({ render }) =>
{
    const out = await render({
        width: 48,
        height: 16,
        frames: FRAMES,
        args: { source: identitySource },
        scene: (game, T, args) =>
        {
            const keys = T.textures(game, 1, 16);

            // Not prioritized: the sprites share a texture and a batch.
            game.add.sprite(0, 0, keys[0]);
            game.add.sprite(16, 0, keys[0]).filters = [ new Phaser.Filter(game, null, args.source) ];
            game.add.sprite(32, 0, keys[0]);
        },
        probes: [ [ 8, 8 ], [ 24, 8 ], [ 40, 8 ] ]
    });

    expectPixel(out.pixels[0], colors.color(0), 'sprite before the filtered sprite');
    expectPixel(out.pixels[1], colors.color(0), 'filtered sprite');
    expectPixel(out.pixels[2], colors.color(0), 'sprite after the filtered sprite');
});

forEachMode('#230: a filtered parent still renders its children', async ({ render }) =>
{
    const out = await render({
        width: 32,
        height: 16,
        frames: FRAMES,
        args: { source: identitySource },
        scene: (game, T, args) =>
        {
            const keys = T.textures(game, 2, 32);

            T.prioritize(game, keys);

            // The child lies inside the parent's bounds so the filter area covers it.
            const parent = game.add.sprite(0, 0, keys[0]);

            parent.height = 16;
            parent.addChild(game.make.sprite(16, 0, keys[1]));
            parent.filters = [ new Phaser.Filter(game, null, args.source) ];
        },
        probes: [ [ 4, 8 ], [ 28, 8 ] ]
    });

    expectPixel(out.pixels[0], colors.color(0), 'filtered parent');
    expectPixel(out.pixels[1], colors.color(1), 'child of the filtered parent');
}, { knownBug: GITHUB + '230 (Phaser.Filter fails when multiTexture is on)', bugModes: [ 'webgl-multi' ] });

/* --- #251 ---------------------------------------------------------------------------------------------------- */

forEachMode('#251: several RenderTextures drawn from the same source all show it', async ({ render }) =>
{
    const out = await render({
        width: 64,
        height: 16,
        frames: FRAMES,
        scene: (game, T) =>
        {
            const keys = T.textures(game, 2, 16);

            T.halves(game, 'halves', 2, 3, 16, 16);
            T.prioritize(game, keys.concat([ 'halves' ]));

            const source = game.make.sprite(0, 0, 'halves');
            const first = game.add.renderTexture(16, 16);
            const second = game.add.renderTexture(16, 16);

            first.renderXY(source, 0, 0, true);
            second.renderXY(source, 0, 0, true);

            game.add.sprite(0, 0, first);
            game.add.sprite(16, 0, second);
            game.add.sprite(32, 0, keys[0]);
            game.add.sprite(48, 0, keys[1]);
        },
        probes: [ [ 4, 8 ], [ 12, 8 ], [ 20, 8 ], [ 28, 8 ], [ 40, 8 ], [ 56, 8 ] ]
    });

    expectPixel(out.pixels[0], colors.color(2), 'first RenderTexture, left half');
    expectPixel(out.pixels[1], colors.color(3), 'first RenderTexture, right half');
    expectPixel(out.pixels[2], colors.color(2), 'second RenderTexture, left half');
    expectPixel(out.pixels[3], colors.color(3), 'second RenderTexture, right half');
    expectPixel(out.pixels[4], colors.color(0), 'sprite after the RenderTextures');
    expectPixel(out.pixels[5], colors.color(1), 'last sprite');
});

forEachMode('#251: a RenderTexture drawn into another RenderTexture', async ({ render }) =>
{
    const out = await render({
        width: 32,
        height: 16,
        frames: FRAMES,
        scene: (game, T) =>
        {
            T.halves(game, 'halves', 2, 3, 16, 16);
            T.prioritize(game, [ 'halves' ]);

            const first = game.add.renderTexture(16, 16);
            const second = game.add.renderTexture(16, 16);

            first.renderXY(game.make.sprite(0, 0, 'halves'), 0, 0, true);
            second.renderXY(game.make.sprite(0, 0, first), 0, 0, true);

            game.add.sprite(0, 0, first);
            game.add.sprite(16, 0, second);
        },
        probes: [ [ 4, 8 ], [ 12, 8 ], [ 20, 8 ], [ 28, 8 ] ]
    });

    expectPixel(out.pixels[0], colors.color(2), 'first RenderTexture, left half');
    expectPixel(out.pixels[1], colors.color(3), 'first RenderTexture, right half');
    expectPixel(out.pixels[2], colors.color(2), 'second RenderTexture, left half');
    expectPixel(out.pixels[3], colors.color(3), 'second RenderTexture, right half');
});

/* --- #691 ---------------------------------------------------------------------------------------------------- */

/* Greyscale; the Android report is about filters on sprites, the desktop one about the neighbours in the batch. */
const greySource = [
    'precision mediump float;',
    'varying vec2 vTextureCoord;',
    'uniform sampler2D uSampler;',
    'void main(void) {',
    '    vec4 c = texture2D(uSampler, vTextureCoord);',
    '    float g = dot(c.rgb, vec3(0.299, 0.587, 0.114));',
    '    gl_FragColor = vec4(g, g, g, c.a);',
    '}'
];

forEachMode('#691: a greyscale filter on a sprite does not corrupt the sprites around it', async ({ render }) =>
{
    const out = await render({
        width: 48,
        height: 16,
        frames: FRAMES,
        args: { source: greySource },
        scene: (game, T, args) =>
        {
            const keys = T.textures(game, 3, 16);

            // Not prioritized: the neighbours share a batch.
            game.add.sprite(0, 0, keys[0]);
            game.add.sprite(16, 0, keys[1]).filters = [ new Phaser.Filter(game, null, args.source) ];
            game.add.sprite(32, 0, keys[2]);
        },
        probes: [ [ 8, 8 ], [ 24, 8 ], [ 40, 8 ] ]
    });

    const c = colors.color(1);
    const grey = Math.round(0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2]);

    expectPixel(out.pixels[0], colors.color(0), 'sprite before the filtered sprite');
    expectPixel(out.pixels[1], [ grey, grey, grey ], 'filtered sprite', 4);
    expectPixel(out.pixels[2], colors.color(2), 'sprite after the filtered sprite');
});
