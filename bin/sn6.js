#!/usr/bin/env node
import { readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { parseSongText } from "../src/song.js";
import { renderWav, encodeMidi } from "../src/render.js";

const root = fileURLToPath(new URL("..", import.meta.url));
const [cmd, file, out] = process.argv.slice(2);

function load(path) {
  return parseSongText(readFileSync(path, "utf8"));
}

switch (cmd) {
  case "info": {
    console.log(JSON.stringify(load(file).info(), null, 2));
    break;
  }
  case "render": {
    const target = out || file.replace(/\.[^.]+$/, "") + ".wav";
    writeFileSync(target, renderWav(load(file)));
    console.log(`Wrote ${target}`);
    break;
  }
  case "midi": {
    const target = out || file.replace(/\.[^.]+$/, "") + ".mid";
    writeFileSync(target, encodeMidi(load(file)));
    console.log(`Wrote ${target}`);
    break;
  }
  case "serve": {
    const port = Number(file) || 4173;
    const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".sn6": "text/plain" };
    createServer(async (req, res) => {
      const path = normalize(join(root, req.url === "/" ? "web/index.html" : decodeURIComponent(req.url)));
      if (!path.startsWith(root)) { res.writeHead(403).end(); return; }
      try {
        const body = await readFile(path);
        res.writeHead(200, { "content-type": types[extname(path)] || "application/octet-stream" }).end(body);
      } catch { res.writeHead(404).end("Not found"); }
    }).listen(port, () => console.log(`SN-6 studio: http://localhost:${port}`));
    break;
  }
  default:
    console.log(`SN-6 — write songs in a few lines

Usage:
  sn6 info   <song.sn6>            Show title, tracks, length, pitch range
  sn6 render <song.sn6> [out.wav]  Render to a 16-bit WAV file
  sn6 midi   <song.sn6> [out.mid]  Export a Standard MIDI File
  sn6 serve  [port]                Open the live-coding web studio`);
    process.exit(cmd ? 1 : 0);
}
