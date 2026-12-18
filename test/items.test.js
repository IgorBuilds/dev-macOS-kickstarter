import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { loadConfig } from '../src/config.js';

const config = loadConfig(fileURLToPath(new URL('../items.yaml', import.meta.url)));
const ids = new Set(config.items.map((i) => i.id));

test('items.yaml loads without problems', () => {
  assert.ok(config.items.length > 30);
});

test('sections in order', () => {
  assert.ok(config.sections.length >= 4);
});

test('required items present', () => {
  for (const id of 'homebrew git mas starship zsh-autosuggestions nvm ni zshrc zprofile claude-code codex claude codex-app google-chrome xcode raycast chrome-extensions keyboard-navigation chrome-swipe'.split(' ')) {
    assert.ok(ids.has(id), `missing ${id}`);
  }
});

test('removed items absent', () => {
  for (const id of 'bartender vscode slack figma webstorm macgpt oh-my-zsh spaceship open-chrome-profile alfred alfred-workflows docker-desktop'.split(' ')) {
    assert.ok(!ids.has(id), `should not have ${id}`);
  }
});

test('every app in apps section has an app bundle name (CLI formulas excepted)', () => {
  for (const i of config.items.filter((x) => x.section === 'apps' && !/^brew install (?!--cask)/.test(x.install ?? ''))) assert.ok(i.app?.length, `${i.id} lacks app`);
});

test('chrome extensions open in Chrome', () => {
  const ext = config.items.find((i) => i.id === 'chrome-extensions');
  assert.equal(ext.browser, 'Google Chrome');
  assert.ok(ext.needs.includes('google-chrome'));
});

test('window items include homebrew, nvm, xcode and every sudo item', () => {
  const w = new Set(config.items.filter((i) => i.window).map((i) => i.id));
  for (const id of ['homebrew', 'nvm', 'xcode', 'teamviewer', 'onedrive', 'tailscale']) assert.ok(w.has(id), id);
  for (const i of config.items) if (i.sudo) assert.ok(i.window, i.id);
});

test('fix M9: NVM after fails if nvm install fails (last line chains with &&)', () => {
  const nvm = config.items.find((i) => i.id === 'nvm');
  assert.match(nvm.after.trim().split('\n').at(-1), /nvm install --lts &&/);
});

const EMOJI = /^\p{Emoji_Presentation}$/u;

test('item emojis are single wide emoji (no U+FE0F) so labels never overlap', () => {
  for (const i of config.items) assert.match(i.emoji, EMOJI, `${i.id}: ${i.emoji} (${[...i.emoji].map((c) => c.codePointAt(0).toString(16)).join(' ')})`);
});

test('section titles start with one wide emoji and a single space', () => {
  for (const s of config.sections) {
    const [first, ...rest] = [...s.title];
    assert.match(first, EMOJI, s.title);
    assert.match(rest.join(''), /^ \S/, s.title);
  }
});

test('mobile section and new tools', () => {
  assert.deepEqual(config.sections.map((s) => s.id), ['dev', 'mobile', 'apps', 'links', 'macos']);
  for (const id of 'pnpm bun deno gh ffmpeg supabase cocoapods watchman eas-cli'.split(' ')) assert.ok(ids.has(id), `missing ${id}`);
  const sec = (id) => config.items.find((i) => i.id === id).section;
  for (const id of ['xcode', 'android-studio', 'cocoapods', 'watchman', 'eas-cli']) assert.equal(sec(id), 'mobile', id);
});

test('pnpm comes from Homebrew, not from an nvm Node', () => {
  assert.equal(config.items.find((i) => i.id === 'pnpm').install, 'brew install pnpm');
});

test('bun and deno also count as installed when already on PATH (official installers)', () => {
  for (const id of ['bun', 'deno']) assert.match(config.items.find((i) => i.id === id).check, new RegExp(`\\|\\| command -v ${id}`));
});

test('free ⌘Space for Raycast: macOS item after Raycast, disables Spotlight hotkey 64 and applies it live', () => {
  const i = config.items.find((x) => x.id === 'spotlight-shortcut');
  assert.ok(i, 'missing spotlight-shortcut');
  assert.equal(i.section, 'macos');
  assert.ok(i.needs.includes('raycast'));
  assert.match(i.check, /AppleSymbolicHotKeys:64:enabled/);
  assert.match(i.install, /-dict-add 64 .*<false\/>/);
  assert.match(i.install, /<integer>32<\/integer><integer>49<\/integer><integer>1048576<\/integer>/);
  assert.match(i.install, /activateSettings -u/);
});

test('OrbStack app via official cask', () => {
  const i = config.items.find((x) => x.id === 'orbstack');
  assert.ok(i, 'missing orbstack');
  assert.equal(i.section, 'dev');
  assert.equal(i.install, 'brew install --cask orbstack');
  assert.deepEqual(i.app, ['OrbStack.app']);
});

test('Sublime Text app via official cask', () => {
  const i = config.items.find((x) => x.id === 'sublime-text');
  assert.ok(i, 'missing sublime-text');
  assert.equal(i.section, 'apps');
  assert.equal(i.install, 'brew install --cask sublime-text');
  assert.deepEqual(i.app, ['Sublime Text.app']);
});

test('heavy apps start unticked in the open-apps step; tips exist for key apps', () => {
  const by = (id) => config.items.find((i) => i.id === id);
  for (const id of ['xcode', 'android-studio']) assert.equal(by(id).heavy, true, id);
  for (const id of ['raycast', 'alt-tab', 'rectangle-pro', 'cleanshot']) assert.ok(by(id).setup, id);
});

test('AltTab on ⌘Tab: macOS item after AltTab, sets its hold key to ⌘ and restarts it', () => {
  const i = config.items.find((x) => x.id === 'alttab-cmd-tab');
  assert.ok(i, 'missing alttab-cmd-tab');
  assert.equal(i.section, 'macos');
  assert.ok(i.needs.includes('alt-tab'));
  assert.match(i.check, /com\.lwouis\.alt-tab-macos holdShortcut/);
  assert.match(i.install, /defaults write com\.lwouis\.alt-tab-macos holdShortcut '<dict><key>secureData<\/key><data>[A-Za-z0-9+/=]+<\/data><key>string<\/key><string>⌘<\/string><\/dict>'/);
  assert.match(i.install, /open -a AltTab/);
});

import { readFileSync as readF } from 'node:fs';

test('ni and eas-cli install globally with pnpm (outside nvm), with Node + PNPM_HOME available', () => {
  for (const [id, pkg, bin] of [['ni', '@antfu/ni', 'ni'], ['eas-cli', 'eas-cli', 'eas']]) {
    const i = config.items.find((x) => x.id === id);
    assert.ok(i.needs.includes('pnpm') && i.needs.includes('nvm'), id);
    assert.match(i.install, new RegExp(`pnpm add -g ${pkg.replace('/', '\\/')}$`), id);
    assert.doesNotMatch(i.install, /npm i -g/, id);
    for (const s of [i.install, i.check]) assert.match(s, /export PNPM_HOME="\$HOME\/Library\/pnpm"/, id);
    assert.match(i.check, new RegExp(`command -v ${bin} `), id);
  }
});

test('~/.nirc item makes ni default to pnpm', () => {
  const i = config.items.find((x) => x.id === 'nirc');
  assert.ok(i, 'missing nirc');
  assert.ok(i.needs.includes('ni'));
  assert.match(i.install, /defaultAgent=pnpm/);
  assert.match(i.install, /globalAgent=pnpm/);
  assert.match(i.check, /defaultAgent=pnpm/);
});

test('.zshrc block puts pnpm global bin on PATH; zshrc needs pnpm', () => {
  const body = readF(new URL('../files/zshrc-block.zsh', import.meta.url), 'utf8');
  assert.match(body, /export PNPM_HOME="\$HOME\/Library\/pnpm"/);
  assert.match(body, /export PATH="\$PNPM_HOME:\$PATH"/);
  assert.ok(config.items.find((x) => x.id === 'zshrc').needs.includes('pnpm'));
});

test('owner macOS preference groups exist as defaults items', () => {
  for (const id of ['key-repeat', 'appearance-files', 'swipe-back-off', 'dock', 'separate-spaces-off', 'finder', 'window-tiling-off', 'menu-bar'])
    { const i = config.items.find((x) => x.id === id); assert.ok(i, `missing ${id}`); assert.equal(i.section, 'macos', id); assert.ok(i.check && i.install, id); }
});

test('ArtCraft Launcher via cask; OmniNotch via its website (no cask)', () => {
  const a = config.items.find((x) => x.id === 'artcraft-launcher');
  assert.equal(a.install, 'brew install --cask artcraft-launcher');
  assert.deepEqual(a.app, ['ArtCraft Launcher.app']);
  const o = config.items.find((x) => x.id === 'omninotch');
  assert.equal(o.kind, 'links');
  assert.equal(o.section, 'apps');
  assert.deepEqual(o.links.map((l) => l.url), ['https://omninotch.app/']);
  assert.deepEqual(o.app, ['OmniNotch.app']);
});

test('Spotify, Calendr, WhatsApp, Telegram, Tailscale via official casks', () => {
  const want = { spotify: ['spotify', 'Spotify.app'], calendr: ['calendr', 'Calendr.app'], whatsapp: ['whatsapp', 'WhatsApp.app'], telegram: ['telegram', 'Telegram.app'], tailscale: ['tailscale-app', 'Tailscale.app'] };
  for (const [id, [cask, app]] of Object.entries(want)) {
    const i = config.items.find((x) => x.id === id);
    assert.ok(i, `missing ${id}`);
    assert.equal(i.section, 'apps', id);
    assert.equal(i.install, `brew install --cask ${cask}`, id);
    assert.deepEqual(i.app, [app], id);
  }
  // .pkg installer → asks for the admin password → own window
  const t = config.items.find((x) => x.id === 'tailscale');
  assert.equal(t.sudo, true);
  assert.equal(t.window, true);
});

test('Raycast replaces Alfred (official cask, owns ⌘Space)', () => {
  const i = config.items.find((x) => x.id === 'raycast');
  assert.equal(i.section, 'apps');
  assert.equal(i.install, 'brew install --cask raycast');
  assert.deepEqual(i.app, ['Raycast.app']);
  assert.match(i.setup, /⌘Space/);
  assert.ok(!config.items.some((x) => x.needs?.includes('alfred')));
});

test('Mole CLI via Homebrew formula, listed under Apps', () => {
  const i = config.items.find((x) => x.id === 'mole');
  assert.ok(i, 'missing mole');
  assert.equal(i.section, 'apps');
  assert.equal(i.install, 'brew install mole');
});

test('Stremio app via official cask', () => {
  const i = config.items.find((x) => x.id === 'stremio');
  assert.ok(i, 'missing stremio');
  assert.equal(i.section, 'apps');
  assert.equal(i.install, 'brew install --cask stremio');
  assert.deepEqual(i.app, ['Stremio.app']);
});
