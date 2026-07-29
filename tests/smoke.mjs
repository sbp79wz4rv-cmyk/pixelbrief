import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const manifest = JSON.parse(await readFile(new URL("../manifest.json", import.meta.url), "utf8"));
const background = await readFile(new URL("../background.js", import.meta.url), "utf8");
const content = await readFile(new URL("../content.js", import.meta.url), "utf8");

assert.equal(manifest.manifest_version, 3);
assert.equal(manifest.version, "0.4.0");
assert.equal(manifest.background.service_worker, "background.js");
assert.deepEqual(manifest.permissions.sort(), ["activeTab", "clipboardWrite", "scripting"].sort());
assert.ok(!manifest.host_permissions, "MVP should not request persistent host access");
assert.match(background, /captureVisibleTab/);
assert.match(content, /class PixelBriefEditor/);
assert.match(content, /Edit/);
assert.match(content, /Lock/);
assert.match(content, /Mark/);
assert.match(content, /附带所选原图并回填/);
assert.match(content, /PixelBrief-target\.png/);
assert.match(content, /attachTargetImage/);
assert.match(content, /findPromptInput/);
assert.match(content, /禁止改用对话中的上一张或最近一张图片/);
assert.match(content, /event\.composedPath\(\)/);
assert.match(content, /isEditableKeyboardTarget/);
assert.match(content, /context-stroke/);
assert.match(content, /updateAnnotationTransform/);
assert.match(content, /transformGeometry/);
assert.match(content, /translateGeometry/);
assert.match(content, /duplicateSelected/);
assert.match(content, /data-annotation-width/);
assert.match(content, /addEventListener\("wheel"/);
assert.match(content, /所有未标注区域均为锁定区域/);
assert.match(content, /禁止新增、删除、移动、缩放或重绘任何未标注内容/);
assert.match(content, /data-intent="protect"/);
assert.match(content, /supportsIntent/);
assert.match(content, /labelPrefix/);
assert.match(content, /自由套索区域/);
assert.match(content, /明确保护的区域/);
assert.match(content, /未标注区域默认锁定/);
assert.match(content, /restoreDraft/);
assert.match(content, /saveDraft/);
assert.match(content, /pixelbrief-ui-size/);
assert.match(content, /data-action="ui-larger"/);
assert.match(content, /shortEdge < 120/);
assert.match(content, /longEdge < 260/);
assert.match(content, /renderedArea < 30000/);
assert.doesNotMatch(content, /closest\("nav, header, button, \[role='button'\]"\)/);
assert.match(content, /data-editor-mode="expand"/);
assert.match(content, /calculateExpandedDimensions/);
assert.match(content, /原图的全部像素必须完整保留/);
assert.match(content, /只允许生成目标画幅相对于原图新增的画布区域/);
assert.match(content, /原图内容完全锁定/);
for (const ratio of ["1:1", "2:3", "3:2", "3:4", "4:3", "4:5", "5:4", "9:16", "16:9"]) {
  assert.ok(content.includes(ratio), `Missing expansion ratio ${ratio}`);
}
for (const color of ["#ff4d4f", "#ffd43b", "#2684ff", "#111827", "#f8fafc"]) {
  assert.match(content, new RegExp(color));
}
assert.doesNotMatch(content, /https?:\/\/(?!www\.w3\.org\/2000\/svg)/);
assert.doesNotMatch(content, /eval\s*\(/);

console.log("PixelBrief smoke checks passed.");
