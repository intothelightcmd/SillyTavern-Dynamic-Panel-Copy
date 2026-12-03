import test from 'node:test';
import assert from 'node:assert/strict';
import { extractDynamicPanelSource } from '../extractor.js';

test('extracts external style and its following panel while excluding RP prose', () => {
  const panel = `<style>\n.panel { color: red; }\n</style>\n<div class="panel"><div>ITEM</div></div>`;
  const source = `*Neo looked down.*\n\n${panel}\n\n**He said nothing.**`;
  const result = extractDynamicPanelSource(source);
  assert.equal(result.found, true);
  assert.equal(result.text, panel);
  assert.equal(result.fragments.length, 1);
});

test('keeps multiple sibling panels and a nested style in one fragment', () => {
  const panel = `<div style="background:#111">\n  <div>FIRST</div>\n  <style>@keyframes bob { from { opacity: 0; } to { opacity: 1; } }</style>\n</div>\n\n<div style="background:#222"><div>SECOND</div></div>`;
  const result = extractDynamicPanelSource(`Before\n${panel}\nAfter`);
  assert.equal(result.text, panel);
  assert.equal(result.fragments.length, 1);
});

test('keeps an outer div containing style, controls, comments, and nested divs', () => {
  const panel = `<div class="diary">\n  <style>.diary { display:block; }</style>\n  <input type="radio" checked>\n  <!-- ENTRY -->\n  <div><span>PAGE</span></div>\n</div>`;
  const result = extractDynamicPanelSource(`Narration\n\n${panel}\n\nDialogue`);
  assert.equal(result.text, panel);
});

test('ignores Markdown emphasis and bold markers', () => {
  const result = extractDynamicPanelSource(`*Action.*\n\n**Dialogue.**\n\n<div>Not styled.</div>`);
  assert.equal(result.found, false);
});

test('ignores HTML examples inside fenced and inline Markdown code', () => {
  const source = `\`\`\`html\n<div style="color:red">EXAMPLE</div>\n\`\`\`\n\nUse \`<div style="color:blue">X</div>\` here.`;
  const result = extractDynamicPanelSource(source);
  assert.equal(result.found, false);
});

test('does not need to know changing preset wrapper tag names', () => {
  const panel = `<style>.p{border:1px solid}</style><div class="p">PANEL</div>`;
  const source = `<thinking>private text</thinking>\nOrdinary chat\n${panel}\n<starter>other metadata</starter>`;
  const result = extractDynamicPanelSource(source);
  assert.equal(result.text, panel);
});

test('preserves a script as source without executing it', () => {
  delete globalThis.__dynamicPanelCopyTest;
  const panel = `<style>.p{color:red}</style><div class="p">PANEL</div><script>globalThis.__dynamicPanelCopyTest = true;</script>`;
  const result = extractDynamicPanelSource(panel);
  assert.equal(result.text, panel);
  assert.equal(globalThis.__dynamicPanelCopyTest, undefined);
});

test('extracts multiple separated panel fragments but drops prose between them', () => {
  const first = `<div style="color:red">ONE</div>`;
  const second = `<style>.two{color:blue}</style><div class="two">TWO</div>`;
  const result = extractDynamicPanelSource(`${first}\nNarration between panels.\n${second}`);
  assert.deepEqual(result.fragments, [first, second]);
  assert.equal(result.text, `${first}\n\n${second}`);
});

test('preserves exact offsets when emoji appear before and inside the panel', () => {
  const panel = `<div style="background:#111"><span>🏠 LIVE MODE 🏊‍♂️💀</span></div>`;
  const source = `Neo looked over. 🕶️🔥\n\n${panel}\n\n*Done.*`;
  const result = extractDynamicPanelSource(source);
  assert.equal(result.text, panel);
});
