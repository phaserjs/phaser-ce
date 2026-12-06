const { forEachMode, expectPixel, expect, colors, BLACK } = require('./helpers');

forEachMode('sprites with different textures each draw their own colour', async ({ render, mode }) =>
{
    const out = await render({
        width: 64,
        height: 32,
        scene: (game, T) =>
        {
            for (let i = 0; i < 3; i++)
            {
                game.add.sprite(i * 16, 0, T.texture(game, 'tex' + i, i, 16, 16));
            }
        },
        probes: [ [ 8, 8 ], [ 24, 8 ], [ 40, 8 ], [ 56, 8 ], [ 8, 24 ] ]
    });

    expectPixel(out.pixels[0], colors.color(0), 'sprite 0');
    expectPixel(out.pixels[1], colors.color(1), 'sprite 1');
    expectPixel(out.pixels[2], colors.color(2), 'sprite 2');
    expectPixel(out.pixels[3], BLACK, 'empty');
    expectPixel(out.pixels[4], BLACK, 'below sprites');
    expect(out.info.multiTexture).toBe(mode === 'webgl-multi');
});
