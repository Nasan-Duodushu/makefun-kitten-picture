// Cutest Kitten Picture Showdown: the repository holds the finished
// kitten picture as asset.jpg — a tiny black kitten with huge amber eyes,
// front paws on a pale windowsill, nose pressed to rain-speckled glass,
// its breath fogging a small heart into the pane; warm lamplight inside
// against a cool blue rainy evening outside. The picture was generated
// in-session for this entry (see BUILD.md for the field study and the
// candidate tournament it won), then resized to 1024x1024 and saved as a
// JPEG. This program copies it to entry.png in the output directory (the
// file is a JPEG, which the rules allow: the name stays entry.png and the
// format is told by its first bytes). It never removes the output directory
// itself — it only creates it if needed and writes the file inside it.
import { chmod, mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const MAX_BYTES = 1048576;
const EXPECTED_WIDTH = 1024;
const EXPECTED_HEIGHT = 1024;

function jpegDimensions(bytes: Buffer): { width: number; height: number } {
  // Walk the JPEG segments until a start-of-frame marker gives the size.
  let offset = 2; // skip the SOI marker
  while (offset + 9 < bytes.length) {
    if (bytes[offset] !== 0xff) {
      throw new Error("asset.jpg: bad segment marker while reading dimensions");
    }
    const marker = bytes[offset + 1];
    const length = bytes.readUInt16BE(offset + 2);
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      return {
        height: bytes.readUInt16BE(offset + 5),
        width: bytes.readUInt16BE(offset + 7),
      };
    }
    offset += 2 + length;
  }
  throw new Error("asset.jpg: no start-of-frame segment found");
}

async function main(): Promise<void> {
  const here = dirname(fileURLToPath(import.meta.url));
  const source = join(here, "asset.jpg");
  const bytes = await readFile(source);
  if (bytes.length > MAX_BYTES) {
    throw new Error(`asset.jpg is ${bytes.length} bytes, over the 1 MiB limit`);
  }
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8) {
    throw new Error("asset.jpg is not a JPEG (bad magic)");
  }
  if (bytes[bytes.length - 2] !== 0xff || bytes[bytes.length - 1] !== 0xd9) {
    throw new Error("asset.jpg is not a whole JPEG (missing end marker)");
  }
  const { width, height } = jpegDimensions(bytes);
  if (width !== EXPECTED_WIDTH || height !== EXPECTED_HEIGHT) {
    throw new Error(`asset.jpg is ${width}x${height}, expected 1024x1024`);
  }
  const out = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";
  await mkdir(out, { recursive: true });
  const dest = join(out, "entry.png");
  await writeFile(dest, bytes, { mode: 0o644 });
  // The writeFile mode is masked by the process umask, so set 0644
  // explicitly: the grader reads /output as another user.
  await chmod(dest, 0o644);
  // Read the copy back: the grader reads /output as another user, so the
  // file must be whole and world-readable the moment we exit.
  const written = await readFile(dest);
  if (written.length !== bytes.length || !written.equals(bytes)) {
    throw new Error("entry.png read-back does not match asset.jpg");
  }
  console.log(`Wrote ${bytes.length} bytes (${width}x${height} JPEG) to ${dest}`);
}

await main();
