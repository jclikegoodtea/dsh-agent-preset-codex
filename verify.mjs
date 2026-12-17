/**
 * Zero-dependency checks for this bundle. Run with: node verify.mjs
 *
 * Covers what a publish would otherwise only discover at install time:
 *   1. the plugin module's contract (one persona section, verbatim text, no interpolation)
 *   2. the prompt body still carries the clauses this preset exists for
 *   3. both preset patches: ids, uniqueness, and that they differ only by the PTC root
 *   4. every shipped file is covered by package.json "files"
 */
import assert from 'node:assert/strict';
import { readFile, readdir, stat } from 'node:fs/promises';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = dirname(fileURLToPath(import.meta.url));
const read = (path) => readFile(join(ROOT, path), 'utf8');

let checks = 0;
const ok = (label) => {
  checks += 1;
  console.log(`PASS  ${label}`);
};

// ── 1. Plugin contract ──────────────────────────────────────────────────────
const { apply, name, inject } = await import('./index.js');
const { CODEX_PROMPT } = await import('./prompt-text.js');

const orders = { DEPLOYMENT_PERSONA_PREFIX: 20 };
const sections = [];
const ctx = {
  systemPrompt: {
    getSectionOrder: (key) => orders[key],
    section(spec) {
      sections.push(spec);
      return () => {};
    },
  },
  effect(factory) {
    factory();
  },
};

apply(ctx);
assert.equal(name, 'codex-prompt');
assert.deepEqual(inject, ['systemPrompt']);
assert.equal(sections.length, 1, '该插件只注册人设一段，harness 身份行交回宿主');
ok('模块导出');

const [persona] = sections;
assert.equal(persona.name, 'deployment:persona-prefix');
assert.equal(persona.order, orders.DEPLOYMENT_PERSONA_PREFIX);
assert.equal(persona.interpolate, false, '正文含字面量，必须关掉插值');
assert.equal(persona.text, CODEX_PROMPT);
ok('人设段注册与顺序');

// ── 2. Prompt body ─────────────────────────────────────────────────────────
for (const marker of [
  '# Voice',
  '# While you work',
  '# Finish what you start',
  '# Do not invent obstacles',
  '# Permission',
  '# The last message',
  '# Tools on this harness',
  '# Workspace rules',
  'Once the user has authorised an action',
  'Do not add a requirement, a policy, a gate',
  'Re-read the request once and check the requirements that could plausibly be wrong',
  'Do not add a second QA harness',
  'do not spawn a reviewer or second opinion for a small task',
  '# Browser work',
  'When this session is not in full-access mode',
  'cua_run_code, or cua when offered',
  'never bypass a user denial',
]) {
  assert.ok(persona.text.includes(marker), `正文缺少关键段：${marker}`);
}

// The body is original work. Keep the upstream prompt it was inspired by out of the file:
// these strings only exist in that upstream text.
for (const banned of [
  'You are an agent working with the user in a shared workspace',
  'Do not invent requirements, rules, or policies that block or delay work',
  'Do not request permission again for an action the user already authorized',
  'The user gets very frustrated',
  'commentary channel',
  'spawn_agent',
  'apply_patch',
]) {
  assert.ok(!persona.text.includes(banned), `正文里出现了上游原文痕迹：${banned}`);
}

assert.ok(!/\{\{/.test(persona.text), '正文里不能留 {{占位符}}：关掉插值后会原样喂给模型');
assert.ok(persona.text.length > 7000, `正文过短：${persona.text.length} 字符`);
ok(`提示词正文（${persona.text.length} 字符 / ${persona.text.split('\n').length} 行）`);

// ── 3. Preset patches ──────────────────────────────────────────────────────
const PATCHES = [
  { file: 'presets/codex-lite.patch.yml', row: 'preset-codex-lite', id: 'codex-lite', order: 9, ptc: false },
  { file: 'presets/codex-ptc-lite.patch.yml', row: 'preset-codex-ptc-lite', id: 'codex-ptc-lite', order: 10, ptc: true },
];

const texts = {};
for (const preset of PATCHES) {
  const text = await read(preset.file);
  texts[preset.id] = text;
  for (const [label, pattern] of [
    ['私有过名残留', /whale/i],
    ['本机绝对路径', /\b[A-Za-z]:[\\/]/],
    ['file: 依赖', /file:/],
    ['node_modules 路径', /node_modules/],
  ]) {
    assert.ok(!pattern.test(text), `${preset.file} 含${label}`);
  }
  assert.ok(text.includes(`    - id: ${preset.row}`), `${preset.file} 缺少预设声明行`);
  assert.ok(text.includes(`        id: ${preset.id}`), `${preset.file} 缺少预设 id`);
  assert.ok(text.includes(`        order: ${preset.order}`), `${preset.file} 的 order 应为 ${preset.order}`);
  assert.ok(text.includes("            name: 'dsh-agent-preset-codex'"), `${preset.file} 的提示词行未指向本包`);
  assert.ok(
    text.includes('            name: \'@deepseek-ai/dsh-tool-registry-ptc\'') === preset.ptc,
    `${preset.file} 的 PTC 执行根与预期不符`,
  );
}
const presetIds = PATCHES.map((preset) => preset.id);
assert.equal(new Set(presetIds).size, presetIds.length, '两个预设的 id 重复');
ok('两个补丁：声明行、id、order、提示词归属');

// 两个预设必须只差 PTC 执行根那一块；其余子插件列表逐字相同。
// 提示词行的行 ID 每个预设各一份，比对时按同一占位符处理。
const comparablePlugins = (text) =>
  text
    .slice(text.indexOf('        plugins:'))
    .trimEnd()
    .replace(
      / *\# ── PTC execution root[^\n]*\n *- id: tool-registry-ptc\n *name: '@deepseek-ai\/dsh-tool-registry-ptc'\n/,
      '',
    )
    .replace(/^ {10}- id: codex-(?:ptc-)?lite-prompt$/m, '          - id: <prompt>');
assert.equal(
  comparablePlugins(texts['codex-ptc-lite']),
  comparablePlugins(texts['codex-lite']),
  '去掉 PTC 执行根后，两个预设的子插件列表必须逐字相同',
);
ok('两个预设：除 PTC 执行根外子插件列表逐字一致');

const names = Object.entries(texts).flatMap(([id, text]) => {
  const found = [...text.matchAll(/^ {10,}name:\s*'?([^'\n]+?)'?\s*$/gm)].map((m) => [id, m[1]]);
  return found;
});
assert.ok(names.every(([, value]) => value !== 'Codex 行为版'), '补丁里还留着旧显示名');
for (const [file, pluginName] of names) {
  const allowed =
    pluginName === 'cordis:group' ||
    pluginName === 'dsh-agent-preset-codex' ||
    pluginName.startsWith('@deepseek-ai/');
  assert.ok(allowed, `${file} 引用了非宿主的包：${pluginName}`);
}
assert.ok(names.length >= 40, `补丁里的插件名太少：${names.length}`);
ok(`两个补丁：${names.length} 个插件行，全部来自宿主`);

// ── 4. Packaging ───────────────────────────────────────────────────────────
const manifest = JSON.parse(await read('package.json'));
assert.equal(manifest.name, 'dsh-agent-preset-codex');
assert.ok(manifest.engines?.dsh, '缺少 engines.dsh');
assert.deepEqual(
  manifest.dsh?.bundle?.patch,
  PATCHES.map((preset) => `./${preset.file}`),
  'dsh.bundle.patch 应列出两个预设补丁',
);
assert.ok(!manifest.dependencies || Object.keys(manifest.dependencies).length === 0, '本包不应有运行时依赖');
assert.ok(!manifest.private, '公开包不能标 private');
ok(`manifest：${manifest.name}@${manifest.version}，engines.dsh=${manifest.engines.dsh}`);

const toRegex = (pattern) =>
  new RegExp(
    `^${pattern
      .replace(/[.+^${}()|[\]\\]/g, '\\$&')
      .replace(/\*\*/g, '\u0000')
      .replace(/\*/g, '[^/]*')
      .replace(/\u0000/g, '.*')}$`,
  );
const matchers = (manifest.files ?? []).map(toRegex);

const entries = await readdir(ROOT, { recursive: true, withFileTypes: true });
const shipped = entries
  .filter((entry) => entry.isFile())
  .map((entry) => relative(ROOT, join(entry.parentPath ?? entry.path, entry.name)).split(sep).join('/'))
  // Repository metadata lives beside the package but is never published.
  .filter((path) => !path.startsWith('node_modules/') && !path.startsWith('.git'));

for (const path of shipped) {
  if (path === 'package.json') continue;
  const covered = matchers.some((matcher) => matcher.test(path));
  assert.ok(covered, `files 清单漏了：${path}`);
}
for (const path of [
  'index.js',
  'prompt-text.js',
  ...PATCHES.map((preset) => preset.file),
  'icon.svg',
  'README.md',
  'LICENSE',
  'verify.mjs',
]) {
  assert.ok(shipped.includes(path), `包内缺少：${path}`);
}
ok(`打包清单覆盖 ${shipped.length} 个文件`);

// ── 5. Display resources ───────────────────────────────────────────────────
for (const locale of ['en', 'zh']) {
  const meta = JSON.parse(await read(`locale/${locale}.json`)).meta;
  assert.ok(meta.title?.length > 0, `locale/${locale}.json 缺 meta.title`);
  assert.ok(meta.description?.length > 20, `locale/${locale}.json 的 meta.description 太短`);
}
ok('locale 元数据');

const icon = await read('icon.svg');
assert.ok(icon.trimStart().startsWith('<svg'), 'icon.svg 不是 SVG');
assert.ok(!/<script|<style|foreignObject|<text/i.test(icon), 'icon.svg 含禁用元素');
const iconBytes = (await stat(join(ROOT, 'icon.svg'))).size;
assert.ok(iconBytes > 0 && iconBytes <= 256 * 1024, `icon.svg 体积越界：${iconBytes}`);
ok(`图标 ${iconBytes} 字节`);

console.log(`\n${checks} 项全部通过。`);
