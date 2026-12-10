const numberField = (id, label, value, min, max, step = 1) => ({ id, label, value, min, max, step, type: 'number' });
const textField = (id, label, value, maxLength = 120) => ({ id, label, value, maxLength, type: 'text' });

// Client commands are copied only; this page never sends commands to a Rust server.
export const CONSOLE_CLIENT_COMMANDS = Object.freeze([
  { id: 'attack-duck', title: 'Auto-Attack + Crouch', category: 'Combat', description: 'Toggles full-auto attack and crouch together. Tap the bound key again to stop.', command: 'attack;duck', key: 'kp1', mostUseful: true, source: 'https://wiki.facepunch.com/rust/Keybinds' },
  { id: 'auto-run', title: 'Auto-Run', category: 'Movement', description: 'Starts moving forward and sprinting until you use a movement key again.', command: 'forward;sprint', key: 'kp2', mostUseful: true, source: 'https://wiki.facepunch.com/rust/Keybinds' },
  { id: 'volume-toggle', title: 'Lower Master Volume (Toggle)', category: 'Audio', description: 'Cycles between a quiet and normal master volume. Adjust both values before copying.', template: '~audio.master {quiet};audio.master {normal}', fields: [numberField('quiet', 'Quiet', '0.2', 0, 1, 0.05), numberField('normal', 'Normal', '1', 0, 1, 0.05)], key: 'kp3', mostUseful: true },
  { id: 'volume-toggle-toast', title: 'Volume Toggle with Readout', category: 'Audio', description: 'Cycles volume values and displays a small on-screen message. This reference command is not listed in the official Rust Wiki; check it with F1 find before binding.', template: '~meta.exec "showtoast 3 Quiet volume" "audio.master {quiet}";meta.exec "showtoast 3 Normal volume" "audio.master {normal}"', fields: [numberField('quiet', 'Quiet', '0.1', 0, 1, 0.05), numberField('normal', 'Normal', '0.8', 0, 1, 0.05)], key: 'm', referenceOnly: true },
  { id: 'craft-add', title: 'Instant Craft', category: 'Crafting', description: 'Adds the selected item to your crafting queue. Availability depends on the server and your permissions.', craftAction: 'add', key: 'kp4', mostUseful: true, source: 'https://wiki.facepunch.com/rust/Keybinds' },
  { id: 'fov-zoom', title: 'Quick FOV Zoom', category: 'Graphics', description: 'Cycles between a zoomed and normal field of view.', template: '~graphics.fov {zoom};graphics.fov {normal}', fields: [numberField('zoom', 'Zoomed FOV', '70', 60, 90), numberField('normal', 'Normal FOV', '90', 60, 90)], key: 'mouse3', source: 'https://wiki.facepunch.com/rust/Keybinds' },
  { id: 'disable-gibs', title: 'Limit Gib Effects', category: 'Performance', description: 'Sets the maximum gib effect count. Use the in-game find command if this variable is unavailable in your build.', template: 'effects.maxgibs {maxGibs}', fields: [numberField('maxGibs', 'Max gibs', '-1', -1, 500)], referenceOnly: true },
  { id: 'look-at-radius', title: 'Precise Look-At Radius', category: 'Quality of life', description: 'Sets the interaction radius. Your screenshot uses 0.01; the Rust Wiki community example lists 20, so check your current build with F1 find before applying.', template: 'client.lookatradius {radius}', fields: [numberField('radius', 'Radius', '0.01', 0.01, 100, 0.01)], referenceOnly: true, source: 'https://wiki.facepunch.com/rust/hitman/wiki' },
  { id: 'head-look-inertia', title: 'Disable Head-Look Inertia', category: 'Quality of life', description: 'Makes alt-look snap back without the usual delay.', template: 'client.headlerp_inertia {enabled}', fields: [{ id: 'enabled', label: 'Inertia', type: 'select', value: 'false', options: [['false', 'Off'], ['true', 'On']] }], source: 'https://wiki.facepunch.com/rust/hitman/wiki' },
  { id: 'hit-marker-detail', title: 'Hit Marker Detail', category: 'Combat', description: 'Changes the amount of detail shown in hit notifications. The example value is taken from your reference.', template: 'hitnotify.notification_level {level}', fields: [numberField('level', 'Level', '2', 0, 5)], referenceOnly: true },
  { id: 'viewmodel-toggle', title: 'Toggle Viewmodel Scale', category: 'Combat', description: 'Cycles the viewmodel field-of-view scaling setting.', template: '~graphics.vm_fov_scale true;graphics.vm_fov_scale false', key: 'c', source: 'https://wiki.facepunch.com/rust/hitman/wiki' },
  { id: 'master-volume', title: 'Master Volume', category: 'Audio', description: 'Sets Rust master volume.', template: 'audio.master {volume}', fields: [numberField('volume', 'Volume', '1', 0, 1, 0.05)] },
  { id: 'music-volume', title: 'Music Volume', category: 'Audio', description: 'Sets Rust music volume without changing other audio.', template: 'audio.music {volume}', fields: [numberField('volume', 'Volume', '0', 0, 1, 0.05)] },
  { id: 'voice-volume', title: 'Voice Chat Volume', category: 'Audio', description: 'Sets in-game voice chat volume.', template: 'audio.voices {volume}', fields: [numberField('volume', 'Volume', '1', 0, 1, 0.05)] },
  { id: 'chat-global', title: 'Say in Global Chat', category: 'Chat', description: 'Copies a keybind that sends a fixed message to global chat.', template: 'chat.say "{message}"', fields: [textField('message', 'Message', 'Hello everyone!')], source: 'https://wiki.facepunch.com/rust/Keybinds' },
  { id: 'chat-team', title: 'Say in Team Chat', category: 'Chat', description: 'Copies a keybind that sends a fixed message to team chat.', template: 'chat.teamsay "{message}"', fields: [textField('message', 'Message', 'On my way!')], source: 'https://wiki.facepunch.com/rust/Keybinds' },
  { id: 'aim-sensitivity', title: 'Lower Sensitivity While Aiming', category: 'Combat', description: 'Uses a lower sensitivity while aiming and restores hip-fire sensitivity when released.', template: '+attack2;+input.sensitivity {aim};input.sensitivity {hip}', fields: [numberField('aim', 'Aiming', '0.45', 0.01, 10, 0.01), numberField('hip', 'Hip', '0.2', 0.01, 10, 0.01)], key: 'mouse1', source: 'https://wiki.facepunch.com/rust/Keybinds' },
  { id: 'mouse-sensitivity', title: 'Mouse Sensitivity', category: 'Combat', description: 'Sets mouse sensitivity directly.', template: 'input.sensitivity {sensitivity}', fields: [numberField('sensitivity', 'Sensitivity', '0.2', 0.01, 10, 0.01)] },
  { id: 'craft-cancel', title: 'Cancel Craft', category: 'Crafting', description: 'Copies a command to cancel the selected item from your crafting queue.', craftAction: 'cancel', referenceOnly: true },
  { id: 'craft-wheel', title: 'Craft on Scroll Wheel', category: 'Crafting', description: 'Queues the selected item each time you scroll up.', craftAction: 'add', key: 'mousewheelup', source: 'https://wiki.facepunch.com/rust/Keybinds' },
  { id: 'field-of-view', title: 'Field of View', category: 'Graphics', description: 'Sets the field of view once. Rust accepts values from 60 to 90.', template: 'graphics.fov {fov}', fields: [numberField('fov', 'FOV', '90', 60, 90)], source: 'https://wiki.facepunch.com/rust/Keybinds' },
  { id: 'toggle-crouch', title: 'Toggle Crouch', category: 'Movement', description: 'Stays crouched until you press the crouch key again.', command: 'duck', key: 'z', source: 'https://wiki.facepunch.com/rust/Keybinds' },
  { id: 'force-gc', title: 'Force Garbage Collection', category: 'Performance', description: 'Requests a garbage collection pass in the client.', command: 'gc.collect', referenceOnly: true },
  { id: 'disconnect', title: 'Disconnect', category: 'Quality of life', description: 'Leaves the current server immediately. Bind this only to a key you will not press accidentally.', command: 'client.disconnect' },
  { id: 'suicide', title: 'Suicide', category: 'Quality of life', description: 'Kills your character and opens the respawn screen. Avoid binding this to an easy-to-hit key.', command: 'kill', source: 'https://wiki.facepunch.com/rust/Keybinds' },
  { id: 'placement-reach-toggle', title: 'Toggle Placement Reach', category: 'Quality of life', description: 'Cycles the look-at radius between zero and the chosen value. This reference command is not listed in the official Rust Wiki; verify it with F1 find.', template: '~meta.exec "showtoast 3 Reach: 0" "client.lookatradius 0";meta.exec "showtoast 3 Reach: {radius}" "client.lookatradius {radius}"', fields: [numberField('radius', 'Radius', '20', 0.01, 100, 0.01)], referenceOnly: true },
]);

export const CONSOLE_ADMIN_COMMANDS = Object.freeze([
  { id: 'craft-add', title: 'Instant Craft', category: 'Crafting', description: 'Adds the selected item to your crafting queue. Requires a server that permits this command.', craftAction: 'add', key: 'kp4', source: 'https://wiki.facepunch.com/rust/Keybinds' },
  { id: 'server-save', title: 'Save Server', category: 'Server', description: 'Writes the current server world state to disk.', command: 'server.save', source: 'https://wiki.facepunch.com/rust/useful_commands' },
  { id: 'server-writecfg', title: 'Write Server Config', category: 'Server', description: 'Writes current server settings to its configuration file.', command: 'server.writecfg', source: 'https://wiki.facepunch.com/rust/useful_commands' },
]);

function formatField(field, value) {
  const raw = String(value ?? field.value ?? '').trim();
  if (field.type === 'number') {
    if (!raw) throw new Error(`${field.label} is required.`);
    const n = Number(raw);
    if (!Number.isFinite(n) || n < field.min || n > field.max) throw new Error(`${field.label} must be between ${field.min} and ${field.max}.`);
    if (field.step === 1 && !Number.isInteger(n)) throw new Error(`${field.label} must be a whole number.`);
    return String(n);
  }
  if (field.type === 'select') {
    if (!field.options.some(([option]) => option === raw)) throw new Error(`Choose a valid ${field.label.toLowerCase()} value.`);
    return raw;
  }
  if (!raw || raw.length > field.maxLength || /[\r\n\0]/.test(raw)) throw new Error(`Enter a valid ${field.label.toLowerCase()}.`);
  return raw.replaceAll('\\', '\\\\').replaceAll('"', '\\"');
}

export function buildConsoleCommand(command, values = {}, craftSelection = null) {
  if (command.craftAction) {
    if (!craftSelection) throw new Error('Choose an item first.');
    return buildCraftCommand(craftSelection.id, values.amount ?? 1, command.craftAction);
  }
  if (command.command) return command.command;
  if (!command.template) throw new Error('This command has no template.');
  return command.template.replace(/\{([A-Za-z][A-Za-z0-9]*)\}/g, (placeholder, id) => {
    const field = (command.fields || []).find((item) => item.id === id);
    if (!field) throw new Error('This command template is incomplete.');
    return formatField(field, values[id] ?? field.value);
  });
}

export function buildConsoleBind(key, command) {
  const binding = String(key || '').trim().toLowerCase();
  const keyToken = '[a-z0-9_]+(?:-[a-z0-9_]+)?';
  if (!new RegExp(`^(?:${keyToken}|\\[(?:${keyToken})(?:\\+${keyToken}){1,2}\\])$`).test(binding)) throw new Error('Enter a valid key name.');
  const value = String(command || '').trim();
  if (!value || value.length > 800 || /[\r\n\0]/.test(value)) throw new Error('Enter a valid console command.');
  return `bind ${binding} "${value.replaceAll('\\', '\\\\').replaceAll('"', '\\"')}"`;
}

export function buildCraftCommand(itemId, amount, action = 'add') {
  const id = String(itemId ?? '').trim(), count = Number(amount);
  if (!/^-?\d+$/.test(id) || !Number.isInteger(count) || count < 1 || count > 1000 || !['add', 'cancel'].includes(action)) throw new Error('Choose an item and an amount from 1 to 1000.');
  return `craft.${action} ${id} ${count}`;
}
