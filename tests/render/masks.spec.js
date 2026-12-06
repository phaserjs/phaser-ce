/* Graphics masks (stencil buffer), alone and combined with filters. */
const { forEachMode, expectPixel, colors, BLACK } = require('./helpers');

const FRAMES = 3;

forEachMode('Sprite masked by a Graphics rectangle', async ({ render }) =>
{
    const out = await render({
        width: 48,
        height: 16,
        frames: FRAMES,
        scene: (game, T) =>
        {
            const keys = T.textures(game, 3, 16);

            T.prioritize(game, keys);

            game.add.sprite(0, 0, keys[0]);

            const masked = game.add.sprite(16, 0, keys[1]);
            const mask = game.make.graphics(0, 0);

            mask.beginFill(0xffffff);
            mask.drawRect(16, 0, 8, 16);
            mask.endFill();
            masked.mask = mask;

            game.add.sprite(32, 0, keys[2]);
        },
        probes: [ [ 8, 8 ], [ 20, 8 ], [ 28, 8 ], [ 40, 8 ] ]
    });

    expectPixel(out.pixels[0], colors.color(0), 'sprite before the masked sprite');
    expectPixel(out.pixels[1], colors.color(1), 'inside the mask');
    expectPixel(out.pixels[2], BLACK, 'outside the mask');
    expectPixel(out.pixels[3], colors.color(2), 'sprite after the masked sprite');
});

forEachMode('Group masked by a Graphics rectangle', async ({ render }) =>
{
    const out = await render({
        width: 64,
        height: 16,
        frames: FRAMES,
        scene: (game, T) =>
        {
            const keys = T.textures(game, 4, 16);

            T.prioritize(game, keys);

            game.add.sprite(0, 0, keys[0]);

            const group = game.add.group();
            const mask = game.make.graphics(0, 0);

            group.add(game.make.sprite(16, 0, keys[1]));
            group.add(game.make.sprite(32, 0, keys[2]));
            mask.beginFill(0xffffff);
            mask.drawRect(16, 0, 24, 16);
            mask.endFill();
            group.mask = mask;

            game.add.sprite(48, 0, keys[3]);
        },
        probes: [ [ 8, 8 ], [ 24, 8 ], [ 36, 8 ], [ 44, 8 ], [ 56, 8 ] ]
    });

    expectPixel(out.pixels[0], colors.color(0), 'sprite before the group');
    expectPixel(out.pixels[1], colors.color(1), 'first child, inside the mask');
    expectPixel(out.pixels[2], colors.color(2), 'second child, inside the mask');
    expectPixel(out.pixels[3], BLACK, 'second child, outside the mask');
    expectPixel(out.pixels[4], colors.color(3), 'sprite after the group');
});

forEachMode('Group with both a mask and a filter (#173)', async ({ render }) =>
{
    const out = await render({
        width: 48,
        height: 16,
        frames: FRAMES,
        args: {
            source: [
                'precision mediump float;',
                'varying vec2 vTextureCoord;',
                'uniform sampler2D uSampler;',
                'void main(void) {',
                '    vec4 c = texture2D(uSampler, vTextureCoord);',
                '    gl_FragColor = vec4(c.b, c.g, c.r, c.a);',
                '}'
            ]
        },
        scene: (game, T, args) =>
        {
            const keys = T.textures(game, 3, 16);

            T.prioritize(game, keys);

            const group = game.add.group();
            const mask = game.make.graphics(0, 0);

            group.add(game.make.sprite(0, 0, keys[1]));
            group.add(game.make.sprite(16, 0, keys[2]));
            mask.beginFill(0xffffff);
            mask.drawRect(0, 0, 16, 16);
            mask.endFill();
            group.mask = mask;
            group.filters = [ new Phaser.Filter(game, null, args.source) ];

            game.add.sprite(32, 0, keys[0]);
        },
        probes: [ [ 8, 8 ], [ 24, 8 ], [ 40, 8 ] ]
    });

    const c = colors.color(1);

    expectPixel(out.pixels[0], [ c[2], c[1], c[0] ], 'child inside the mask is filtered');
    expectPixel(out.pixels[1], BLACK, 'child outside the mask is hidden');
    expectPixel(out.pixels[2], colors.color(0), 'sprite after the group');
}, { knownBug: 'https://github.com/phaserjs/phaser-ce/issues/173 (a filter on a masked Group breaks the mask)' });
