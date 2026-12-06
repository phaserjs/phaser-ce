/*
 * Phaser.Creature uses its own shader and binds its texture to unit 0 without updating
 * PIXI.WebGLRenderer.textureArray. The pack is a tiny synthetic one: a single 16x16 quad (see fixtures/).
 * Creature only runs in WebGL.
 */
const { forEachMode, expectPixel, colors, BLACK } = require('./helpers');
const pack = require('./fixtures/creature-quad.json');

const FRAMES = 3;

/* The quad covers x = 16..32, y = 0..16 for a creature at (16, 0). `play()` is required: the first pose is computed there. */

forEachMode('Creature renders its texture', async ({ render }) =>
{
    const out = await render({
        width: 48,
        height: 16,
        frames: FRAMES,
        args: { pack: pack },
        scene: (game, T, args) =>
        {
            const key = T.texture(game, 'ctex', 1, 16, 16);

            game.cache.addJSON('creature-pack', null, args.pack);

            const creature = game.add.creature(16, 0, key, 'creature-pack');

            creature.play(true);
            creature.setAnimationPlaySpeed(0.0001);
        },
        probes: [ [ 8, 8 ], [ 24, 8 ], [ 40, 8 ] ]
    });

    expectPixel(out.pixels[0], BLACK, 'left of the creature');
    expectPixel(out.pixels[1], colors.color(1), 'creature');
    expectPixel(out.pixels[2], BLACK, 'right of the creature');
});

forEachMode('Creature between two sprites that share a texture', async ({ render }) =>
{
    const out = await render({
        width: 64,
        height: 16,
        frames: FRAMES,
        args: { pack: pack },
        scene: (game, T, args) =>
        {
            const keys = T.textures(game, 2, 16);

            game.cache.addJSON('creature-pack', null, args.pack);

            // Not prioritized: in multi-texture mode every texture uses unit 0, which is also what Creature binds.
            game.add.sprite(0, 0, keys[0]);

            const creature = game.add.creature(16, 0, keys[1], 'creature-pack');

            creature.play(true);
            creature.setAnimationPlaySpeed(0.0001);

            game.add.sprite(48, 0, keys[0]);
        },
        probes: [ [ 8, 8 ], [ 24, 8 ], [ 56, 8 ] ]
    });

    expectPixel(out.pixels[0], colors.color(0), 'sprite before creature');
    expectPixel(out.pixels[1], colors.color(1), 'creature');
    expectPixel(out.pixels[2], colors.color(0), 'sprite after creature');
});

forEachMode('Creature with prioritized textures', async ({ render }) =>
{
    const out = await render({
        width: 64,
        height: 16,
        frames: FRAMES,
        args: { pack: pack },
        scene: (game, T, args) =>
        {
            const keys = T.textures(game, 3, 16);

            T.prioritize(game, keys);
            game.cache.addJSON('creature-pack', null, args.pack);

            game.add.sprite(0, 0, keys[0]);

            const creature = game.add.creature(16, 0, keys[1], 'creature-pack');

            creature.play(true);
            creature.setAnimationPlaySpeed(0.0001);

            game.add.sprite(48, 0, keys[2]);
        },
        probes: [ [ 8, 8 ], [ 24, 8 ], [ 56, 8 ] ]
    });

    expectPixel(out.pixels[0], colors.color(0), 'sprite before creature');
    expectPixel(out.pixels[1], colors.color(1), 'creature');
    expectPixel(out.pixels[2], colors.color(2), 'sprite after creature');
});
