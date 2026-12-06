/*
 * Batch boundaries in WebGLSpriteBatch: texture units, batch size, and
 * state changes (blend mode, shader) inside one batch.
 * Every scene renders several frames so that texture-unit caches are warm.
 */
const { forEachMode, expectPixel, expect, colors, BLACK } = require('./helpers');

const FRAMES = 3;
const GREEN = [ 0, 255, 0 ];

/* --- Distinct textures in one frame, around the texture-unit limit ------------------------------------------- */

const COLS = 10;
const CELL = 8;
const MAX_SPRITES = 80;

const textureCountCases = [
    { name: '1 texture', mult: 0, add: 1 },
    { name: '2 textures', mult: 0, add: 2 },
    { name: 'maxTextures-1 textures', mult: 1, add: -1 },
    { name: 'maxTextures textures', mult: 1, add: 0 },
    { name: 'maxTextures+1 textures', mult: 1, add: 1 },
    { name: '2*maxTextures textures', mult: 2, add: 0 }
];

const cellProbes = [];

for (let i = 0; i < MAX_SPRITES; i++)
{
    cellProbes.push([ (i % COLS) * CELL + CELL / 2, Math.floor(i / COLS) * CELL + CELL / 2 ]);
}

textureCountCases.forEach(function (c)
{
    // With priority, every texture gets a unit (wrapping past maxTextures-1). Without it, multi-texture mode keeps everything on unit 0.
    [ true, false ].forEach(function (priority)
    {
        const title = c.name + ' in one frame' + (priority ? ' (setTexturePriority)' : '');
        const options = priority ? undefined : { modes: [ 'webgl-multi' ] };

        forEachMode(title, async ({ render }) =>
        {
            const out = await render({
                width: COLS * CELL,
                height: (MAX_SPRITES / COLS) * CELL,
                frames: FRAMES,
                args: { mult: c.mult, add: c.add, priority: priority, cols: COLS, cell: CELL, limit: MAX_SPRITES },
                scene: (game, T, args) =>
                {
                    const max = game.renderer.maxTextures;
                    const count = Math.min(args.limit, args.mult * max + args.add);
                    const keys = T.textures(game, count, args.cell);

                    if (args.priority)
                    {
                        T.prioritize(game, keys);
                    }

                    for (let i = 0; i < count; i++)
                    {
                        game.add.sprite((i % args.cols) * args.cell, Math.floor(i / args.cols) * args.cell, keys[i]);
                    }

                    return { count: count, max: max };
                },
                probes: cellProbes
            });

            const count = out.result.count;

            expect(count).toBeGreaterThan(0);

            for (let i = 0; i < MAX_SPRITES; i++)
            {
                expectPixel(out.pixels[i], i < count ? colors.color(i) : BLACK, 'sprite ' + i + ' of ' + count + ' (maxTextures ' + out.result.max + ')');
            }
        }, options);
    });
});

/* --- Sprite counts around the batch size (2000) and the half-full buffer upload threshold (1000) --------------- */

const SPRITE = 2;
const PER_ROW = 100;
const countProbeIndexes = [ 0, 1, 999, 1000, 1001, 1998, 1999, 2000, 2001, 2499 ];
const countProbes = countProbeIndexes.map(function (i)
{
    return [ (i % PER_ROW) * SPRITE + SPRITE / 2, Math.floor(i / PER_ROW) * SPRITE + SPRITE / 2 ];
});

[ 1000, 1001, 1999, 2000, 2001, 2500 ].forEach(function (total)
{
    [ 1, 4 ].forEach(function (textureCount)
    {
        forEachMode(total + ' sprites, ' + textureCount + ' texture(s)', async ({ render }) =>
        {
            const out = await render({
                width: PER_ROW * SPRITE,
                height: (2500 / PER_ROW) * SPRITE,
                frames: FRAMES,
                args: { total: total, textureCount: textureCount, sprite: SPRITE, perRow: PER_ROW },
                scene: (game, T, args) =>
                {
                    const keys = T.textures(game, args.textureCount, args.sprite);

                    T.prioritize(game, keys);

                    for (let i = 0; i < args.total; i++)
                    {
                        game.add.sprite((i % args.perRow) * args.sprite, Math.floor(i / args.perRow) * args.sprite, keys[i % args.textureCount]);
                    }
                },
                probes: countProbes
            });

            countProbeIndexes.forEach(function (index, n)
            {
                expectPixel(out.pixels[n], index < total ? colors.color(index % textureCount) : BLACK, 'sprite ' + index + ' of ' + total);
            });
        });
    });
});

/* --- State changes inside one batch --------------------------------------------------------------------------- */

forEachMode('blend mode changes between sprites sharing a batch', async ({ render }) =>
{
    const out = await render({
        width: 64,
        height: 16,
        frames: FRAMES,
        scene: (game, T) =>
        {
            const keys = T.textures(game, 2, 16);

            T.prioritize(game, keys);

            game.add.sprite(0, 0, keys[0]);

            const add = game.add.sprite(8, 0, keys[1]);

            add.blendMode = PIXI.blendModes.ADD;

            game.add.sprite(32, 0, keys[0]);
        },
        probes: [ [ 4, 8 ], [ 12, 8 ], [ 20, 8 ], [ 40, 8 ], [ 60, 8 ] ]
    });

    const a = colors.color(0);
    const b = colors.color(1);

    expectPixel(out.pixels[0], a, 'normal only');
    expectPixel(out.pixels[1], a.map(function (v, i) { return Math.min(255, v + b[i]); }), 'additive over normal');
    expectPixel(out.pixels[2], b, 'additive over black');
    expectPixel(out.pixels[3], a, 'normal after additive');
    expectPixel(out.pixels[4], BLACK, 'empty');
}, { knownBug: 'renderBatch rebinds the active texture unit to the first texture of each sub-batch (https://github.com/phaserjs/phaser-ce/issues/231, PRs #761 and #770)', bugModes: [ 'webgl-multi' ] });

forEachMode('a sprite with its own shader between two default-shader sprites', async ({ render }) =>
{
    const out = await render({
        width: 48,
        height: 16,
        frames: FRAMES,
        scene: (game, T) =>
        {
            const keys = T.textures(game, 2, 16);

            T.prioritize(game, keys);

            const filter = new Phaser.Filter(game, null, [
                'precision mediump float;',
                'void main(void) {',
                '    gl_FragColor = vec4(0.0, 1.0, 0.0, 1.0);',
                '}'
            ]);

            game.add.sprite(0, 0, keys[0]);
            game.add.sprite(16, 0, keys[0]).shader = filter;
            game.add.sprite(32, 0, keys[1]);
        },
        probes: [ [ 8, 8 ], [ 24, 8 ], [ 40, 8 ] ]
    });

    expectPixel(out.pixels[0], colors.color(0), 'before shader');
    expectPixel(out.pixels[1], GREEN, 'custom shader');
    expectPixel(out.pixels[2], colors.color(1), 'after shader');
}, { knownBug: 'sprite.shader in a shared multi-texture batch renders the neighbouring default-shader sprite black; custom shaders also fail with Phaser.Filter in multi-texture mode (root cause not yet investigated)', bugModes: [ 'webgl-multi' ] });

/* --- Texture reuse patterns ---------------------------------------------------------------------------------- */

const reusePattern = [ 0, 1, 0, 2, 0, 1, 2, 2, 0 ];

[ true, false ].forEach(function (priority)
{
    forEachMode('textures re-used after other textures' + (priority ? ' (setTexturePriority)' : ''), async ({ render }) =>
    {
        const out = await render({
            width: reusePattern.length * 8,
            height: 8,
            frames: FRAMES,
            args: { pattern: reusePattern, priority: priority },
            scene: (game, T, args) =>
            {
                const keys = T.textures(game, 3, 8);

                if (args.priority)
                {
                    T.prioritize(game, keys);
                }

                args.pattern.forEach(function (t, i)
                {
                    game.add.sprite(i * 8, 0, keys[t]);
                });
            },
            probes: reusePattern.map(function (t, i) { return [ i * 8 + 4, 4 ]; })
        });

        reusePattern.forEach(function (t, i)
        {
            expectPixel(out.pixels[i], colors.color(t), 'sprite ' + i + ' (texture ' + t + ')');
        });
    }, priority ? undefined : { modes: [ 'webgl-multi' ] });
});
