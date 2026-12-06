/*
 * Distinct, bright colours indexed by integer. Shared by the browser harness
 * (window.RenderColors) and the Node specs (require('./colors')).
 */
(function (root, factory)
{
    if (typeof module === 'object' && module.exports)
    {
        module.exports = factory();
    }
    else
    {
        root.RenderColors = factory();
    }
}(this, function ()
{
    function hsvToRgb (h, s, v)
    {
        const c = v * s;
        const x = c * (1 - Math.abs((h / 60) % 2 - 1));
        const m = v - c;
        let rgb;

        if (h < 60) { rgb = [ c, x, 0 ]; }
        else if (h < 120) { rgb = [ x, c, 0 ]; }
        else if (h < 180) { rgb = [ 0, c, x ]; }
        else if (h < 240) { rgb = [ 0, x, c ]; }
        else if (h < 300) { rgb = [ x, 0, c ]; }
        else { rgb = [ c, 0, x ]; }

        return rgb.map(function (n) { return Math.round((n + m) * 255); });
    }

    /* Colour `i` as [ r, g, b ]. Golden-angle hues keep neighbours apart; values stay >= 0.6 so none is near the black background. */
    function color (i)
    {
        return hsvToRgb((i * 137.508) % 360, 1, i % 2 ? 0.65 : 1);
    }

    function css (rgb)
    {
        return 'rgb(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ')';
    }

    return { color: color, css: css };
}));
