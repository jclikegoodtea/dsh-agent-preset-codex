/**
 * Zero-dependency checks for this bundle. Run with: node verify.mjs
 *
 * Covers four things that a publish would otherwise only discover at install time:
 *   1. the plugin module's contract (two prompt sections, verbatim text, no interpolation)
 *   2. the prompt body still carries the clauses this preset exists for
 *   3. the patch names no local path and no private package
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

const orders = { HARNESS_IDENTITY: 5, DEPLOYMENT_PERSONA_PREFIX: 20 };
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
assert.equal(sections.length, 2, '该插件只注册两段');
ok('模块导出');

const [identity, persona] = sections;
assert.equal(identity.name, 'harness:identity');
assert.equal(identity.text, '', 'identity 段必须置空');
assert.equal(identity.order, orders.HARNESS_IDENTITY);
assert.equal(persona.name, 'deployment:persona-prefix');
assert.equal(persona.order, orders.DEPLOYMENT_PERSONA_PREFIX);
assert.equal(persona.interpolate, false, '正文含字面量，必须关掉插值');
assert.equal(persona.text, CODEX_PROMPT);
ok('两段注册与顺序');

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
  'Before declaring done, re-read the request',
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

// ── 3. Patch lint ──────────────────────────────────────────────────────────
const patch = await read('cordis.patch.yml');
for (const [label, pattern] of [
  ['私有过名残留', /whale/i],
  ['本机绝对路径', /\b[A-Za-z]:[\\/]/],
  ['file: 依赖', /file:/],
  ['node_modules 路径', /node_modules/],
]) {
  assert.ok(!pattern.test(patch), `cordis.patch.yml 含${label}`);
}
assert.ok(patch.includes('    - id: preset-codex-behavior'), '缺少预设声明行');
assert.ok(patch.includes('        id: codex-behavior'), '缺少预设 id');
assert.ok(patch.includes("            name: 'dsh-agent-preset-codex'"), '提示词行未指向本包');

const names = [...patch.matchAll(/^\s*name:\s*'?([^'\n]+?)'?\s*$/gm)]
  .map((m) => m[1])
  // Display names carry spaces or CJK; module names never do.
  .filter((value) => /^[@A-Za-z0-9_./:-]+$/.test(value));
assert.ok(names.length >= 20, `补丁里的插件名太少：${names.length}`);
for (const pluginName of names) {
  const allowed =
    pluginName === 'cordis:group' ||
    pluginName === 'dsh-agent-preset-codex' ||
    pluginName.startsWith('@deepseek-ai/');
  assert.ok(allowed, `补丁引用了非宿主的包：${pluginName}`);
}
ok(`补丁：${names.length} 个插件行，全部来自宿主`);

// ── 4. Packaging ───────────────────────────────────────────────────────────
const manifest = JSON.parse(await read('package.json'));
assert.equal(manifest.name, 'dsh-agent-preset-codex');
assert.ok(manifest.engines?.dsh, '缺少 engines.dsh');
assert.equal(manifest.dsh?.bundle?.patch, './cordis.patch.yml');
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
for (const path of ['index.js', 'prompt-text.js', 'cordis.patch.yml', 'icon.svg', 'README.md', 'LICENSE', 'verify.mjs']) {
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
