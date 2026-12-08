import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { inflateSync } from "node:zlib";
import { test } from "node:test";

test("all iOS launch PNGs are complete and decode at their declared dimensions", () => {
  const folder = new URL("../../public/splash/", import.meta.url);
  const names = readdirSync(folder).filter(n => n.endsWith(".png"));
  assert.ok(names.includes("ios-1170x2532.png"));
  for (const name of names) {
    const data = readFileSync(new URL(name, folder));
    const [,w,h] = /ios-(\d+)x(\d+)\.png/.exec(name);
    assert.equal(data.readUInt32BE(16), +w);
    assert.equal(data.readUInt32BE(20), +h);
    let offset = 8, ended = false;
    const idat = [];
    while (offset + 12 <= data.length) {
      const len = data.readUInt32BE(offset), type = data.toString("ascii",offset+4,offset+8);
      assert.ok(offset+12+len<=data.length, name + " truncated chunk");
      if(type==="IDAT") idat.push(data.subarray(offset+8,offset+8+len));
      offset += 12+len;
      if(type==="IEND"){ended=true;break;}
    }
    assert.ok(ended && offset===data.length,name);
    assert.equal(inflateSync(Buffer.concat(idat)).length,(+w+1)*+h,name);
  }
});
