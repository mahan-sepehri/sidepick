// Writes README.store.md: the README as the extension stores get it.
// The stores refuse a README with an SVG image from a host they don't trust
// (vsce: "SVGs are restricted in README.md"), so those lines stay on GitHub only.
// ship.sh and the release workflow package with --readme-path README.store.md.
"use strict";
const fs = require("fs"), path = require("path");
const root = path.join(__dirname, "..");
const NOT_FOR_STORES = [/glama\.ai\/mcp\/servers\/[^)\s]*\.svg/];
const lines = fs.readFileSync(path.join(root, "README.md"), "utf8").split("\n");
const kept = lines.filter(l => !NOT_FOR_STORES.some(re => re.test(l)));
fs.writeFileSync(path.join(root, "README.store.md"), kept.join("\n"));
console.log(`README.store.md written (${lines.length - kept.length} line${lines.length - kept.length === 1 ? "" : "s"} left out for the stores)`);
