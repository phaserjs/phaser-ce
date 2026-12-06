/*
 * One test per game object (or object configuration) that has its own `_renderWebGL()` path or batching behaviour.
 * Canvas is 32 x 16 unless stated otherwise.
 */
const { forEachMode, expectPixel, expect, colors, BLACK } = require('./helpers');

const FRAMES = 3;

forEachMode('Sprite: position, scale and rotation', async ({ render }) =>
{
    const out = await render({
        width: 64,
        height: 32,
        frames: FRAMES,
        scene: (game, T) =>
        {
            const keys = [ T.halves(game, 'h', 0, 1, 16, 16), T.texture(game, 'solid', 2, 8, 8) ];

            T.prioritize(game, keys);

            // Rotated 90 degrees clockwise about its centre: the left (colour 0) half ends up on top.
            const rotated = game.add.sprite(16, 16, keys[0]);

            rotated.anchor.set(0.5);
            rotated.rotation = Math.PI / 2;

            // 8px texture scaled x2 at (40, 0): covers 40..56 x 0..16.
            const scaled = game.add.sprite(40, 0, keys[1]);

            scaled.scale.set(2);
        },
        probes: [ [ 16, 12 ], [ 16, 20 ], [ 4, 4 ], [ 48, 8 ], [ 58, 8 ] ]
    });

    expectPixel(out.pixels[0], colors.color(0), 'top half of rotated sprite');
    expectPixel(out.pixels[1], colors.color(1), 'bottom half of rotated sprite');
    expectPixel(out.pixels[2], BLACK, 'outside rotated sprite');
    expectPixel(out.pixels[3], colors.color(2), 'inside scaled sprite');
    expectPixel(out.pixels[4], BLACK, 'outside scaled sprite');
});

forEachMode('Image: tint and alpha', async ({ render }) =>
{
    const out = await render({
        width: 48,
        height: 16,
        frames: FRAMES,
        scene: (game, T) =>
        {
            const keys = T.textures(game, 2, 16);

            T.prioritize(game, keys);

            game.add.image(0, 0, keys[1]).tint = 0x808080;
            game.add.image(16, 0, keys[0]).alpha = 0.5;
            game.add.image(32, 0, keys[1]).tint = 0xff0000;
        },
        probes: [ [ 8, 8 ], [ 24, 8 ], [ 40, 8 ] ]
    });

    const c1 = colors.color(1);
    const c0 = colors.color(0);

    expectPixel(out.pixels[0], c1.map(function (v) { return v * 128 / 255; }), 'half tint');
    expectPixel(out.pixels[1], c0.map(function (v) { return v * 0.5; }), 'half alpha', 3, 255);
    expectPixel(out.pixels[2], [ 0, 0, 0 ], 'tint removing all channels');
});

forEachMode('Sprite: spritesheet frames', async ({ render }) =>
{
    const out = await render({
        width: 32,
        height: 16,
        frames: FRAMES,
        scene: (game, T) =>
        {
            T.halves(game, 'sheet', 0, 1, 16, 8);
            game.cache.addSpriteSheet('frames', null, game.cache.getImage('sheet'), 8, 8);

            T.prioritize(game, [ 'sheet' ]);

            game.add.sprite(0, 0, 'frames', 0);
            game.add.sprite(16, 0, 'frames', 1);
        },
        probes: [ [ 4, 4 ], [ 20, 4 ], [ 4, 12 ] ]
    });

    expectPixel(out.pixels[0], colors.color(0), 'frame 0');
    expectPixel(out.pixels[1], colors.color(1), 'frame 1');
    expectPixel(out.pixels[2], BLACK, 'below the 8px frame');
});

forEachMode('Sprite: BitmapData texture that changes', async ({ render }) =>
{
    const out = await render({
        width: 32,
        height: 16,
        frames: 1,
        scene: async (game, T) =>
        {
            const bmd = game.add.bitmapData(16, 16);
            const c0 = T.color(0);
            const c1 = T.color(1);

            bmd.fill(c0[0], c0[1], c0[2]);
            game.add.sprite(0, 0, bmd);
            game.add.sprite(16, 0, T.texture(game, 'other', 3, 16, 16));

            await T.renders(game, 3);

            bmd.fill(c1[0], c1[1], c1[2]);

            await T.renders(game, 2);
        },
        probes: [ [ 8, 8 ], [ 24, 8 ] ]
    });

    expectPixel(out.pixels[0], colors.color(1), 'BitmapData after fill');
    expectPixel(out.pixels[1], colors.color(3), 'sprite next to it');
});

forEachMode('Text', async ({ render }) =>
{
    const out = await render({
        width: 64,
        height: 32,
        frames: FRAMES,
        scene: (game, T) =>
        {
            T.prioritize(game, [ T.texture(game, 'other', 1, 16, 16) ]);

            // U+2588 FULL BLOCK fills most of its cell.
            game.add.text(0, 0, '\u2588\u2588\u2588', { font: '32px monospace', fill: '#00ff00' });
            game.add.sprite(48, 16, 'other');
        },
        probes: [ [ 8, 14 ], [ 16, 16 ], [ 24, 16 ], [ 56, 24 ] ]
    });

    let green = 0;

    for (let i = 0; i < 3; i++)
    {
        if (out.pixels[i][1] > 200 && out.pixels[i][0] < 40 && out.pixels[i][2] < 40)
        {
            green++;
        }
    }

    expect(green, 'probes inside the glyphs that are green').toBeGreaterThan(0);
    expectPixel(out.pixels[3], colors.color(1), 'sprite next to the text');
});

forEachMode('BitmapText', async ({ render }) =>
{
    const out = await render({
        width: 48,
        height: 16,
        frames: FRAMES,
        scene: (game, T) =>
        {
            // Two 8x8 glyphs, "A" (colour 0) and "B" (colour 1).
            const canvas = document.createElement('canvas');

            canvas.width = 16;
            canvas.height = 8;

            const ctx = canvas.getContext('2d');

            ctx.fillStyle = 'rgb(' + T.color(0).join(',') + ')';
            ctx.fillRect(0, 0, 8, 8);
            ctx.fillStyle = 'rgb(' + T.color(1).join(',') + ')';
            ctx.fillRect(8, 0, 8, 8);

            const xml = new DOMParser().parseFromString(
                '<font><info face="test" size="8"/><common lineHeight="8"/><chars count="2">' +
                '<char id="65" x="0" y="0" width="8" height="8" xoffset="0" yoffset="0" xadvance="8"/>' +
                '<char id="66" x="8" y="0" width="8" height="8" xoffset="0" yoffset="0" xadvance="8"/>' +
                '</chars></font>', 'text/xml');

            game.cache.addBitmapFont('font', null, canvas, xml, 'xml');

            T.prioritize(game, [ T.texture(game, 'other', 2, 16, 16) ]);

            game.add.bitmapText(0, 0, 'font', 'AB', 8);
            game.add.sprite(32, 0, 'other');
        },
        probes: [ [ 4, 4 ], [ 12, 4 ], [ 20, 4 ], [ 40, 8 ] ]
    });

    expectPixel(out.pixels[0], colors.color(0), 'glyph A');
    expectPixel(out.pixels[1], colors.color(1), 'glyph B');
    expectPixel(out.pixels[2], BLACK, 'after the text');
    expectPixel(out.pixels[3], colors.color(2), 'sprite next to the text');
});

forEachMode('TileSprite tiles its texture', async ({ render }) =>
{
    const out = await render({
        width: 48,
        height: 16,
        frames: FRAMES,
        scene: (game, T) =>
        {
            const keys = [ T.halves(game, 'tile', 0, 1, 8, 8), T.texture(game, 'other', 2, 16, 16) ];

            T.prioritize(game, keys);

            game.add.tileSprite(0, 0, 32, 16, keys[0]);
            game.add.sprite(32, 0, keys[1]);
        },
        probes: [ [ 2, 4 ], [ 6, 4 ], [ 10, 12 ], [ 14, 12 ], [ 26, 4 ], [ 30, 4 ], [ 40, 8 ] ]
    });

    expectPixel(out.pixels[0], colors.color(0), 'tile 0 left');
    expectPixel(out.pixels[1], colors.color(1), 'tile 0 right');
    expectPixel(out.pixels[2], colors.color(0), 'tile 1 left');
    expectPixel(out.pixels[3], colors.color(1), 'tile 1 right');
    expectPixel(out.pixels[4], colors.color(0), 'tile 3 left');
    expectPixel(out.pixels[5], colors.color(1), 'tile 3 right');
    expectPixel(out.pixels[6], colors.color(2), 'sprite next to the TileSprite');
});

forEachMode('Rope', async ({ render }) =>
{
    const out = await render({
        width: 48,
        height: 16,
        frames: FRAMES,
        scene: (game, T) =>
        {
            const keys = [ T.halves(game, 'rope', 0, 1, 16, 16), T.texture(game, 'other', 2, 16, 16) ];

            T.prioritize(game, keys);

            const points = [];

            for (let x = 0; x <= 32; x += 8)
            {
                points.push(new Phaser.Point(x, 8));
            }

            // A leading sprite keeps this test independent of the Rope-first problem below.
            game.add.sprite(32, 0, keys[1]);
            game.add.rope(0, 0, keys[0], null, points);
        },
        probes: [ [ 4, 8 ], [ 28, 8 ], [ 40, 8 ] ]
    });

    expectPixel(out.pixels[0], colors.color(0), 'start of rope');
    expectPixel(out.pixels[1], colors.color(1), 'end of rope');
    expectPixel(out.pixels[2], colors.color(2), 'sprite next to the rope');
});

forEachMode('Rope as the first object drawn', async ({ render }) =>
{
    const out = await render({
        width: 48,
        height: 16,
        frames: FRAMES,
        scene: (game, T) =>
        {
            const key = T.halves(game, 'rope', 0, 1, 16, 16);
            const points = [];

            T.prioritize(game, [ key ]);

            for (let x = 0; x <= 32; x += 8)
            {
                points.push(new Phaser.Point(x, 8));
            }

            game.add.rope(0, 0, key, null, points);
        },
        probes: [ [ 4, 8 ], [ 28, 8 ] ]
    });

    expectPixel(out.pixels[0], colors.color(0), 'start of rope');
    expectPixel(out.pixels[1], colors.color(1), 'end of rope');
}, { knownBug: 'a Rope drawn before any sprite raises GL_INVALID_OPERATION; likely StripShader enables aTextureIndex without a buffer (root cause not yet confirmed)' });

forEachMode('Graphics', async ({ render }) =>
{
    const out = await render({
        width: 48,
        height: 16,
        frames: FRAMES,
        scene: (game, T) =>
        {
            T.prioritize(game, [ T.texture(game, 'other', 2, 16, 16) ]);

            const graphics = game.add.graphics(0, 0);

            graphics.beginFill(0x00ff00);
            graphics.drawRect(0, 0, 16, 16);
            graphics.endFill();
            graphics.beginFill(0xff00ff, 1);
            graphics.drawCircle(24, 8, 12);
            graphics.endFill();

            game.add.sprite(32, 0, 'other');
        },
        probes: [ [ 8, 8 ], [ 24, 8 ], [ 24, 1 ], [ 40, 8 ] ]
    });

    expectPixel(out.pixels[0], [ 0, 255, 0 ], 'rectangle');
    expectPixel(out.pixels[1], [ 255, 0, 255 ], 'circle');
    expectPixel(out.pixels[2], BLACK, 'outside the circle');
    expectPixel(out.pixels[3], colors.color(2), 'sprite after Graphics');
});

forEachMode('SpriteBatch', async ({ render }) =>
{
    const out = await render({
        width: 48,
        height: 16,
        frames: FRAMES,
        scene: (game, T) =>
        {
            const keys = T.textures(game, 3, 16);

            T.prioritize(game, keys);

            const batch = game.add.spriteBatch();

            batch.create(0, 0, keys[0]);
            batch.create(16, 0, keys[0]);
            game.add.sprite(32, 0, keys[1]);
        },
        probes: [ [ 8, 8 ], [ 24, 8 ], [ 40, 8 ] ]
    });

    expectPixel(out.pixels[0], colors.color(0), 'first batch child');
    expectPixel(out.pixels[1], colors.color(0), 'second batch child');
    expectPixel(out.pixels[2], colors.color(1), 'sprite after the batch');
});

forEachMode('SpriteBatch with children that use different textures', async ({ render }) =>
{
    const out = await render({
        width: 48,
        height: 16,
        frames: FRAMES,
        scene: (game, T) =>
        {
            const keys = T.textures(game, 3, 16);

            const batch = game.add.spriteBatch();

            batch.create(0, 0, keys[0]);
            batch.create(16, 0, keys[1]);
            batch.create(32, 0, keys[2]);
        },
        probes: [ [ 8, 8 ], [ 24, 8 ], [ 40, 8 ] ]
    });

    expectPixel(out.pixels[0], colors.color(0), 'first child');
    expectPixel(out.pixels[1], colors.color(1), 'second child');
    expectPixel(out.pixels[2], colors.color(2), 'third child');
});

forEachMode('Group: nesting, alpha and tint', async ({ render }) =>
{
    const out = await render({
        width: 48,
        height: 16,
        frames: FRAMES,
        scene: (game, T) =>
        {
            const keys = T.textures(game, 3, 16);

            T.prioritize(game, keys);

            const outer = game.add.group();
            const inner = game.add.group(outer);

            outer.alpha = 0.5;
            inner.add(game.make.sprite(0, 0, keys[0]));
            outer.add(game.make.sprite(16, 0, keys[1]));
            game.add.sprite(32, 0, keys[2]);
        },
        probes: [ [ 8, 8 ], [ 24, 8 ], [ 40, 8 ] ]
    });

    expectPixel(out.pixels[0], colors.color(0).map(function (v) { return v / 2; }), 'nested child inherits alpha');
    expectPixel(out.pixels[1], colors.color(1).map(function (v) { return v / 2; }), 'direct child inherits alpha');
    expectPixel(out.pixels[2], colors.color(2), 'sprite outside the group');
});

forEachMode('Particle', async ({ render }) =>
{
    const out = await render({
        width: 32,
        height: 16,
        frames: FRAMES,
        scene: (game, T) =>
        {
            const keys = T.textures(game, 2, 16);

            T.prioritize(game, keys);

            game.world.add(new Phaser.Particle(game, 0, 0, keys[0]));
            game.add.sprite(16, 0, keys[1]);
        },
        probes: [ [ 8, 8 ], [ 24, 8 ] ]
    });

    expectPixel(out.pixels[0], colors.color(0), 'particle');
    expectPixel(out.pixels[1], colors.color(1), 'sprite next to the particle');
});

forEachMode('TilemapLayer', async ({ render }) =>
{
    const out = await render({
        width: 32,
        height: 16,
        frames: FRAMES,
        scene: (game, T) =>
        {
            T.halves(game, 'tiles', 0, 1, 16, 8);
            T.prioritize(game, [ 'tiles', T.texture(game, 'other', 2, 8, 8) ]);

            const map = game.add.tilemap();

            map.addTilesetImage('tiles', 'tiles', 8, 8);

            const layer = map.create('layer', 4, 2, 8, 8);

            map.putTile(0, 0, 0, layer);
            map.putTile(1, 1, 0, layer);
            layer.renderSettings.enableScrollDelta = false;

            game.add.sprite(24, 8, 'other');
        },
        probes: [ [ 4, 4 ], [ 12, 4 ], [ 20, 4 ], [ 28, 12 ] ]
    });

    expectPixel(out.pixels[0], colors.color(0), 'tile 0');
    expectPixel(out.pixels[1], colors.color(1), 'tile 1');
    expectPixel(out.pixels[2], BLACK, 'empty tile');
    expectPixel(out.pixels[3], colors.color(2), 'sprite over the layer');
});
