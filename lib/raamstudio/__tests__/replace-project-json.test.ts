import { crc32, deflateRawSync } from "node:zlib";

import { replaceProjectJson } from "../project-archive";
import { readRaamstudioPayload } from "../read-project";

function zipEntries(files: { name: string; raw: Buffer }[]): Buffer {
  const locals: Buffer[] = [];
  const centrals: Buffer[] = [];
  let offset = 0;
  for (const file of files) {
    const data = deflateRawSync(file.raw);
    const name = Buffer.from(file.name);
    const sum = crc32(file.raw);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(8, 8);
    local.writeUInt32LE(sum, 14);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(file.raw.length, 22);
    local.writeUInt16LE(name.length, 26);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(8, 10);
    central.writeUInt32LE(sum, 16);
    central.writeUInt32LE(data.length, 20);
    central.writeUInt32LE(file.raw.length, 24);
    central.writeUInt16LE(name.length, 28);
    central.writeUInt32LE(offset, 42);
    locals.push(local, name, data);
    centrals.push(central, name);
    offset += local.length + name.length + data.length;
  }
  const centralBuf = Buffer.concat(centrals);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(files.length, 8);
  eocd.writeUInt16LE(files.length, 10);
  eocd.writeUInt32LE(centralBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, centralBuf, eocd]);
}

describe("replaceProjectJson", () => {
  it("updates project.json and keeps the other entry", async () => {
    const archive = zipEntries([
      {
        name: "project.json",
        raw: Buffer.from(JSON.stringify({
          format: "thielemans-raamstudio-project",
          window_markers: [{ number: "0.1" }],
          keep: "blijft",
        })),
      },
      { name: "assets/foto.txt", raw: Buffer.from("foto-bytes") },
    ]);
    const replaced = replaceProjectJson(archive, {
      format: "thielemans-raamstudio-project",
      window_markers: [{ number: "0.1", projectleader_note: "bewaard" }],
      keep: "blijft",
    });
    const payload = await readRaamstudioPayload(replaced);
    expect(payload.keep).toBe("blijft");
    expect(payload.window_markers).toEqual([{ number: "0.1", projectleader_note: "bewaard" }]);
    expect(replaced.includes(deflateRawSync(Buffer.from("foto-bytes")))).toBe(true);
    expect(replaced.includes(Buffer.from("assets/foto.txt"))).toBe(true);
  });
});
