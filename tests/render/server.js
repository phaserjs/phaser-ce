/* eslint-env node */
/*
 * Minimal static file server for the rendering tests.
 * Serves only `dist/` (built bundles) and `tests/render/` (harness, fixtures).
 */
const http = require('http');
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..', '..');
const allowedDirs = [ path.join(root, 'dist'), path.join(root, 'tests', 'render') ];
const port = Number(process.argv[2]) || 8123;

const types = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.png': 'image/png'
};

http.createServer(function (req, res)
{
    let pathname;

    try
    {
        pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    }
    catch (e)
    {
        res.writeHead(400);
        res.end();

        return;
    }

    const file = path.resolve(root, '.' + pathname);
    const allowed = allowedDirs.some(function (dir) { return file.startsWith(dir + path.sep); });

    if (!allowed)
    {
        res.writeHead(403);
        res.end();

        return;
    }

    fs.readFile(file, function (err, data)
    {
        if (err)
        {
            res.writeHead(404);
            res.end();

            return;
        }

        res.writeHead(200, {
            'Content-Type': types[path.extname(file)] || 'application/octet-stream',
            'Cache-Control': 'no-store'
        });
        res.end(data);
    });
}).listen(port, '127.0.0.1');
