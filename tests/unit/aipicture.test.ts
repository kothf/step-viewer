// Picture on a face (docs/FRS-ai.md 7.14, AIV7): picture files, picture marks, requests carrying several pictures.
import { test } from "node:test";
import assert from "node:assert/strict";
import { isPictureFile, pictureSize, pictureProblem, PICTURE_SIDE, PICTURE_MAX_BYTES } from "../../src/ai/visual/picture";
import { pictureMark, renumberPictures, faceFrame, marksText, markSize, pointMark, MAX_PICTURES } from "../../src/ai/visual/marks";
import { chatRequest, picturesOf } from "../../src/ai/providers";
import { turnMessages } from "../../src/ai/prompt";

const PNG = "data:image/png;base64,AAAA";
const JPG = "data:image/jpeg;base64,BBBB";

test("AT-AIV7-1 picture files: types, sizes, refusals", () => {
  assert.ok(isPictureFile("photo.JPG", ""));
  assert.ok(isPictureFile("x", "image/webp"));
  assert.ok(!isPictureFile("plate.step", ""));
  assert.ok(!isPictureFile("logo.svg", "image/svg+xml"), "SVG is not read as a picture");
  assert.ok(!isPictureFile("photo.png", "text/plain"), "the type wins over the name");
  assert.deepEqual(pictureSize(4000, 3000), { w: PICTURE_SIDE, h: 768 });
  assert.deepEqual(pictureSize(800, 600), { w: 800, h: 600 }, "never scaled up");
  assert.deepEqual(pictureSize(5000, 2), { w: 1024, h: 1 }, "at least 1 px");
  assert.deepEqual(pictureSize(0, 10), { w: 0, h: 0 });
  assert.equal(pictureProblem("a.png", "image/png", 1000), null);
  assert.match(pictureProblem("a.txt", "text/plain", 10)!, /Only pictures/);
  assert.match(pictureProblem("a.png", "image/png", PICTURE_MAX_BYTES + 1)!, /larger than 20 MB/);
  assert.equal(MAX_PICTURES, 4);
});

test("AT-AIV7-2 picture marks: a point on the face that names its picture; numbered in order", () => {
  const on = { face: "f1:top", feature: "Base", n: 1 };
  const f = faceFrame([0, 0, 1], [0, 0, 4]);
  const m = pictureMark(on, f, [10, -5, 4], [0, 0, 1], { image: 1, name: "x".repeat(120), w: 640, h: 480 });
  const p = pointMark(on, f, [10, -5, 4], [0, 0, 1]);
  assert.equal(m.kind, "picture");
  assert.deepEqual(m.at, p.at); assert.deepEqual(m.points, p.points); assert.equal(m.flat, true);
  assert.equal(m.picture!.name.length, 80, "long names are cut");
  assert.equal(markSize(m), "");
  const b = pictureMark({ ...on, n: 3 }, null, [0, 0, 0], [1, 0, 0], { image: 3, name: "b.jpg", w: 10, h: 10 });
  const out = renumberPictures([p, b, { ...m, n: 4 }]);
  assert.equal(out[0].picture, undefined);
  assert.equal(out[1].picture!.image, 1);
  assert.equal(out[2].picture!.image, 2);
  const text = marksText([m]);
  assert.match(text, /"kind":"picture"/);
  assert.ok(!text.includes("data:image"), "the picture itself never goes in the text");
  assert.match(text, /picture\.image/);
});

test("AT-AIV7-3 a request carries every picture, the view first, for each provider", () => {
  const msgs = turnMessages([{ role: "user", content: "old", image: PNG, images: [JPG] }, { role: "assistant", content: "ok" }], "make this", PNG, [JPG, PNG]);
  assert.equal(msgs.length, 3);
  assert.equal(msgs[0].image, undefined, "history keeps no pictures");
  assert.equal(msgs[0].images, undefined);
  assert.deepEqual(picturesOf(msgs[2]), [PNG, JPG, PNG]);
  assert.equal(turnMessages([], "hi").at(-1)!.images, undefined);
  assert.deepEqual(turnMessages([], "hi", null, [JPG]).at(-1)!.images, [JPG]);

  const C = { system: "S", messages: [{ role: "user" as const, content: "here", image: PNG, images: [JPG] }], model: "m" };
  const o = JSON.parse(chatRequest({ dialect: "openai", base: "http://x/v1", key: "" }, C).init.body!);
  const oc = o.messages.at(-1).content;
  assert.equal(oc[0].type, "text");
  assert.deepEqual(oc.slice(1).map((c: { image_url: { url: string } }) => c.image_url.url), [PNG, JPG]);
  const a = JSON.parse(chatRequest({ dialect: "anthropic", base: "https://a/v1", key: "k" }, C).init.body!);
  const ac = a.messages.at(-1).content;
  assert.deepEqual(ac.slice(0, 2).map((c: { source: { media_type: string } }) => c.source.media_type), ["image/png", "image/jpeg"]);
  assert.equal(ac[2].text, "here");
  const g = JSON.parse(chatRequest({ dialect: "gemini", base: "https://g/v1beta", key: "g" }, { ...C, model: "models/x" }).init.body!);
  const gp = g.contents.at(-1).parts;
  assert.deepEqual(gp.slice(0, 2).map((p: { inline_data: { mime_type: string } }) => p.inline_data.mime_type), ["image/png", "image/jpeg"]);
  assert.equal(gp[2].text, "here");
});
