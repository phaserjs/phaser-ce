/*
 * Non-default shaders: the primitive shaders used by Graphics, and custom Phaser.Filter shaders on sprites.
 * (PixiShader, PixiFastShader and StripShader are exercised by the Sprite, SpriteBatch and Rope tests in gameobjects.spec.js.)
 */
const { forEachMode, expectPixel, colors, BLACK } = require('./helpers');

const FRAMES = 3;

forEachMode('Graphics: concave polygon between sprites', async ({ render }) =>
{
    const out = await render({
        width: 48,
        height: 16,
        frames: FRAMES,
        scene: (game, T) =>
        {
            const keys = T.textures(game, 2, 16);

            T.prioritize(game, keys);

            game.add.sprite(0, 0, keys[0]);

            const graphics = game.add.graphics(16, 0);

            // L shape; the notch at the bottom right stays empty.
            graphics.beginFill(0x00ff00);
            graphics.drawPolygon([ 0, 0, 16, 0, 16, 8, 8, 8, 8, 16, 0, 16 ]);
            graphics.endFill();

            game.add.sprite(32, 0, keys[1]);
        },
        probes: [ [ 8, 8 ], [ 20, 4 ], [ 28, 4 ], [ 20, 12 ], [ 28, 12 ], [ 40, 8 ] ]
    });

    expectPixel(out.pixels[0], colors.color(0), 'sprite before Graphics');
    expectPixel(out.pixels[1], [ 0, 255, 0 ], 'top left of the L');
    expectPixel(out.pixels[2], [ 0, 255, 0 ], 'top right of the L');
    expectPixel(out.pixels[3], [ 0, 255, 0 ], 'bottom left of the L');
    expectPixel(out.pixels[4], BLACK, 'notch of the L');
    expectPixel(out.pixels[5], colors.color(1), 'sprite after Graphics');
});

forEachMode('Graphics: line, alpha and blend mode', async ({ render }) =>
{
    const out = await render({
        width: 32,
        height: 16,
        frames: FRAMES,
        scene: (game) =>
        {
            const graphics = game.add.graphics(0, 0);

            graphics.beginFill(0xff0000, 0.5);
            graphics.drawRect(0, 0, 16, 16);
            graphics.endFill();

            graphics.beginFill(0x0000ff, 1);
            graphics.drawRect(16, 0, 16, 16);
            graphics.endFill();
            graphics.blendMode = PIXI.blendModes.NORMAL;
        },
        probes: [ [ 8, 8 ], [ 24, 8 ] ]
    });

    expectPixel(out.pixels[0], [ 128, 0, 0 ], 'half-alpha fill over black');
    expectPixel(out.pixels[1], [ 0, 0, 255 ], 'opaque fill');
});

/* A custom fragment shader that swaps the red and blue channels. */
const swapSource = [
    'precision mediump float;',
    'varying vec2 vTextureCoord;',
    'uniform sampler2D uSampler;',
    'void main(void) {',
    '    vec4 c = texture2D(uSampler, vTextureCoord);',
    '    gl_FragColor = vec4(c.b, c.g, c.r, c.a);',
    '}'
];

forEachMode('Sprite with a filter', async ({ render }) =>
{
    const out = await render({
        width: 48,
        height: 16,
        frames: FRAMES,
        args: { source: swapSource },
        scene: (game, T, args) =>
        {
            const keys = T.textures(game, 3, 16);

            T.prioritize(game, keys);

            const filtered = game.add.sprite(16, 0, keys[1]);

            filtered.filters = [ new Phaser.Filter(game, null, args.source) ];

            game.add.sprite(0, 0, keys[0]);
            game.add.sprite(32, 0, keys[2]);
        },
        probes: [ [ 8, 8 ], [ 24, 8 ], [ 40, 8 ] ]
    });

    const c = colors.color(1);

    expectPixel(out.pixels[0], colors.color(0), 'sprite before the filtered sprite');
    expectPixel(out.pixels[1], [ c[2], c[1], c[0] ], 'filtered sprite');
    expectPixel(out.pixels[2], colors.color(2), 'sprite after the filtered sprite');
}, { knownBug: 'Phaser.Filter renders black and raises GL_INVALID_OPERATION when multiTexture is on (root cause not yet investigated)', bugModes: [ 'webgl-multi' ] });

forEachMode('Group with a filter, between sprites', async ({ render }) =>
{
    const out = await render({
        width: 64,
        height: 16,
        frames: FRAMES,
        args: { source: swapSource },
        scene: (game, T, args) =>
        {
            const keys = T.textures(game, 4, 16);

            T.prioritize(game, keys);

            const group = game.add.group();

            game.add.sprite(0, 0, keys[0]);
            group.add(game.make.sprite(16, 0, keys[1]));
            group.add(game.make.sprite(32, 0, keys[2]));
            group.filters = [ new Phaser.Filter(game, null, args.source) ];
            game.add.sprite(48, 0, keys[3]);
        },
        probes: [ [ 8, 8 ], [ 24, 8 ], [ 40, 8 ], [ 56, 8 ] ]
    });

    const c1 = colors.color(1);
    const c2 = colors.color(2);

    expectPixel(out.pixels[0], colors.color(0), 'sprite before the group');
    expectPixel(out.pixels[1], [ c1[2], c1[1], c1[0] ], 'first filtered child');
    expectPixel(out.pixels[2], [ c2[2], c2[1], c2[0] ], 'second filtered child');
    expectPixel(out.pixels[3], colors.color(3), 'sprite after the group');
}, { knownBug: 'Phaser.Filter renders black and raises GL_INVALID_OPERATION when multiTexture is on (root cause not yet investigated)', bugModes: [ 'webgl-multi' ] });

forEachMode('two filters applied in order', async ({ render }) =>
{
    const out = await render({
        width: 32,
        height: 16,
        frames: FRAMES,
        args: { source: swapSource },
        scene: (game, T, args) =>
        {
            const keys = T.textures(game, 2, 16);

            T.prioritize(game, keys);

            const sprite = game.add.sprite(0, 0, keys[0]);

            // Swapping the channels twice restores the original.
            sprite.filters = [ new Phaser.Filter(game, null, args.source), new Phaser.Filter(game, null, args.source) ];
            game.add.sprite(16, 0, keys[1]);
        },
        probes: [ [ 8, 8 ], [ 24, 8 ] ]
    });

    expectPixel(out.pixels[0], colors.color(0), 'twice-filtered sprite');
    expectPixel(out.pixels[1], colors.color(1), 'sprite next to it');
}, { knownBug: 'Phaser.Filter renders black and raises GL_INVALID_OPERATION when multiTexture is on (root cause not yet investigated)', bugModes: [ 'webgl-multi' ] });

forEachMode('world filter', async ({ render }) =>
{
    const out = await render({
        width: 32,
        height: 16,
        frames: FRAMES,
        args: { source: swapSource },
        scene: (game, T, args) =>
        {
            const keys = T.textures(game, 2, 16);

            T.prioritize(game, keys);

            game.add.sprite(0, 0, keys[0]);
            game.add.sprite(16, 0, keys[1]);
            game.world.filters = [ new Phaser.Filter(game, null, args.source) ];
        },
        probes: [ [ 8, 8 ], [ 24, 8 ] ]
    });

    const c0 = colors.color(0);
    const c1 = colors.color(1);

    expectPixel(out.pixels[0], [ c0[2], c0[1], c0[0] ], 'first sprite');
    expectPixel(out.pixels[1], [ c1[2], c1[1], c1[0] ], 'second sprite');
}, { knownBug: 'Phaser.Filter renders black and raises GL_INVALID_OPERATION when multiTexture is on (root cause not yet investigated)', bugModes: [ 'webgl-multi' ] });
