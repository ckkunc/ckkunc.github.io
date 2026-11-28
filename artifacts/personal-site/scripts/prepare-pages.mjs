import { mkdir, writeFile } from "node:fs/promises";

const about = new URL("../dist/public/about/", import.meta.url);
await mkdir(about, { recursive: true });
await writeFile(new URL("index.html", about), `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta http-equiv="refresh" content="0; url=../#about" />
    <link rel="canonical" href="https://chris-kim.dev/" />
    <title>Chris Kim</title>
  </head>
  <body><a href="../#about">About Chris Kim</a></body>
</html>
`);
