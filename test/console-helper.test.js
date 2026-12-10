import test from 'node:test';
import assert from 'node:assert/strict';
import { buildConsoleBind, buildConsoleCommand, buildCraftCommand, CONSOLE_CLIENT_COMMANDS, CONSOLE_ADMIN_COMMANDS } from '../public/console-helper.js';

test('console helper offers the documented client commands and admin tools', () => {
  assert.ok(CONSOLE_CLIENT_COMMANDS.some((command) => command.command === 'attack;duck'));
  assert.ok(CONSOLE_ADMIN_COMMANDS.some((command) => command.id === 'craft-add'));
  for (const category of ['Combat', 'Movement', 'Audio', 'Crafting', 'Graphics', 'Performance', 'Quality of life', 'Chat']) {
    assert.ok(CONSOLE_CLIENT_COMMANDS.some((command) => command.category === category), `missing ${category} commands`);
  }
});

test('bind and craft command builders validate user-entered values', () => {
  assert.equal(buildConsoleBind('kp1', 'attack;duck'), 'bind kp1 "attack;duck"');
  assert.equal(buildCraftCommand('-2072273936', 2), 'craft.add -2072273936 2');
  assert.equal(buildCraftCommand('-2072273936', 2, 'cancel'), 'craft.cancel -2072273936 2');
  assert.throws(() => buildConsoleBind('kp1;quit', 'attack'), /valid key/);
  assert.equal(buildConsoleBind('[leftshift+mouse1]', '+attack2;+input.sensitivity 0.45;input.sensitivity 0.2'), 'bind [leftshift+mouse1] "+attack2;+input.sensitivity 0.45;input.sensitivity 0.2"');
  assert.throws(() => buildCraftCommand('hello', 1), /Choose an item/);
  assert.throws(() => buildCraftCommand('1', 1001), /Choose an item/);
});

test('console command templates validate settings and safely quote chat text', () => {
  const volume = CONSOLE_CLIENT_COMMANDS.find((command) => command.id === 'volume-toggle');
  assert.equal(buildConsoleCommand(volume, { quiet: '0.15', normal: '0.9' }), '~audio.master 0.15;audio.master 0.9');
  const chat = CONSOLE_CLIENT_COMMANDS.find((command) => command.id === 'chat-global');
  assert.equal(buildConsoleCommand(chat, { message: 'Hello "Rust"' }), 'chat.say "Hello \\"Rust\\""');
  assert.throws(() => buildConsoleCommand(volume, { quiet: '2', normal: '1' }), /between 0 and 1/);
  assert.throws(() => buildConsoleCommand(chat, { message: 'hello\nquit' }), /valid message/);
});
