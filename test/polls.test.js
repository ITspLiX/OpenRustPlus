import test from 'node:test';
import assert from 'node:assert/strict';
import { Polls, POLL, parsePollArgs, parseDuration } from '../src/polls.js';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function setup(members = []) {
  const events = [];
  const app = { data: { polls: { active: null, history: [] } }, save() {} };
  const rust = { event: (k, t) => events.push([k, t]), s: { team: { leader: '1', members } }, settings: { data: { prefix: '!' } } };
  return { polls: new Polls({ app, rust }), events, app, rust };
}

test('parseDuration / parsePollArgs', () => {
  assert.equal(parseDuration('90'), 90);
  assert.equal(parseDuration('2m'), 120);
  assert.equal(parseDuration('30S'), 30);
  assert.equal(parseDuration('abc'), null);
  assert.deepEqual(parsePollArgs(['2m', 'Raid?', '|', 'Ja', '|', 'Nein']), { seconds: 120, question: 'Raid?', options: ['Ja', 'Nein'] });
  assert.deepEqual(parsePollArgs(['Wer', 'kocht?']), { seconds: null, question: 'Wer kocht?', options: [] });
  // Eine Zahl ohne Einheit am Anfang gehört zur Frage
  assert.equal(parsePollArgs(['5', 'Leute', 'da?']).question, '5 Leute da?');
});

test('Start: Standard Ja/Nein, 120 s, Ankündigung', () => {
  const { polls, events } = setup();
  const { poll } = polls.start({ question: 'Raid heute?', by: 'Chris' });
  assert.deepEqual(poll.options.map((o) => o.text), ['Ja', 'Nein']);
  assert.equal(poll.seconds, 120);
  assert.ok(Math.abs(poll.endsAt - poll.startedAt - 120000) < 50);
  assert.equal(events[0][0], 'poll');
  assert.match(events[0][1], /!vote/);
});

test('Start: Validierung', () => {
  const { polls } = setup();
  assert.throws(() => polls.start({ question: '', by: 'a' }), /Frage fehlt/);
  assert.throws(() => polls.start({ question: 'x'.repeat(POLL.maxQuestion + 1), by: 'a' }), /zu lang/);
  assert.throws(() => polls.start({ question: 'q', options: ['nur eine'], by: 'a' }), /Mindestens 2/);
  assert.throws(() => polls.start({ question: 'q', options: ['1', '2', '3', '4', '5', '6', '7'], by: 'a' }), /Höchstens 6/);
  assert.throws(() => polls.start({ question: 'q', options: ['a', 'A'], by: 'a' }), /doppelt/);
  assert.throws(() => polls.start({ question: 'q', seconds: 14, by: 'a' }), /15–1800/);
  assert.throws(() => polls.start({ question: 'q', seconds: 1801, by: 'a' }), /15–1800/);
  polls.start({ question: 'q', seconds: 15, by: 'a' });
  polls.end();
  polls.start({ question: 'q', seconds: 1800, by: 'a' });
  assert.throws(() => polls.start({ question: 'zweite', by: 'a' }), /läuft schon/);
});

test('Tags in Eingaben werden entfernt (Rust-Chat-Rich-Text)', () => {
  const { polls } = setup();
  const { poll } = polls.start({ question: '<color=red>Hi</color>?', options: ['<b>a', 'b'], by: 'x' });
  assert.ok(!/[<>]/.test(poll.question + poll.options.map((o) => o.text).join('')));
});

test('Abstimmen per Nummer und Text, Stimme ändern', () => {
  const { polls } = setup();
  polls.start({ question: 'Essen?', options: ['Pizza', 'Pasta', 'Burger'], by: 'a' });
  assert.equal(polls.resolveOption('2'), 1);
  assert.equal(polls.resolveOption('burger'), 2);
  assert.equal(polls.resolveOption('pi'), 0);   // eindeutiger Anfang
  assert.equal(polls.resolveOption('p'), -1);   // mehrdeutig
  assert.equal(polls.resolveOption('0'), -1);
  assert.equal(polls.resolveOption('4'), -1);
  let r = polls.vote('s1', 'Anna', 0);
  assert.equal(r.changed, false); assert.equal(r.total, 1);
  r = polls.vote('s1', 'Anna', 1);
  assert.equal(r.changed, true); assert.equal(r.total, 1);   // eine Stimme pro Person
  polls.vote('s2', 'Ben', 1);
  assert.deepEqual(polls.counts(), [0, 2, 0]);
  assert.throws(() => polls.vote('s3', 'X', 3), /Ungültige/);
  assert.throws(() => polls.vote('s3', 'X', -1), /Ungültige/);
  assert.throws(() => polls.vote('s3', 'X', 1.5), /Ungültige/);
});

test('Ende: Gewinner, Gleichstand, keine Stimmen, Verlauf', () => {
  const { polls, events, app } = setup();
  polls.start({ question: 'A oder B?', options: ['A', 'B'], by: 'x' });
  polls.vote('1', 'x', 0); polls.vote('2', 'y', 0); polls.vote('3', 'z', 1);
  let r = polls.end();
  assert.match(r.text, /Result: A/); assert.match(r.text, /A 2 \(67 %\)/); assert.equal(r.total, 3);
  assert.equal(polls.active, null);
  assert.equal(app.data.polls.history[0].options[0].votes, 2);

  polls.start({ question: 'Tie?', options: ['A', 'B'], by: 'x' });
  polls.vote('1', 'x', 0); polls.vote('2', 'y', 1);
  assert.match(polls.end().text, /Tie: A \/ B/);

  polls.start({ question: 'Leer?', by: 'x' });
  assert.match(polls.end().text, /no votes/);
  assert.equal(app.data.polls.history.length, 3);
  assert.equal(events.filter(([k]) => k === 'poll').length, 6);
  assert.throws(() => polls.end(), /keine Umfrage/);
});

test('Verlauf ist auf 20 Einträge begrenzt', () => {
  const { polls, app } = setup();
  for (let i = 0; i < 25; i++) { polls.start({ question: `q${i}`, by: 'a' }); polls.end(); }
  assert.equal(app.data.polls.history.length, POLL.historySize);
  assert.equal(app.data.polls.history[0].question, 'q24');
  assert.equal(new Set(app.data.polls.history.map((p) => p.id)).size, POLL.historySize);
});

test('Ablauf per tick()', () => {
  const { polls } = setup();
  polls.start({ question: 'q', seconds: 15, by: 'a' });
  polls.tick(); assert.ok(polls.active);
  polls.active.endsAt = Date.now() - 1;
  polls.tick(); assert.equal(polls.active, null);
});

test('Vorzeitiges Ende, wenn alle Online-Mitglieder abgestimmt haben', async () => {
  const members = [{ steamId: '1', isOnline: true }, { steamId: '2', isOnline: true }, { steamId: '3', isOnline: false }];
  const { polls } = setup(members);
  polls.start({ question: 'q', by: 'a' });
  polls.vote('1', 'A', 0); await sleep(10); assert.ok(polls.active);
  polls.vote('2', 'B', 1); await sleep(10); assert.equal(polls.active, null); // Offline-Mitglied 3 zählt nicht
});

test('Web-Stimmen zählen, beenden die Umfrage aber nicht vorzeitig', async () => {
  const { polls } = setup([{ steamId: '1', isOnline: true }]);
  polls.start({ question: 'q', by: 'a' });
  polls.vote('web:chris', 'chris', 0); await sleep(10); assert.ok(polls.active);
  assert.deepEqual(polls.counts(), [1, 0]);
});

test('Beenden darf Ersteller oder Teamleader', () => {
  const { polls } = setup();
  polls.start({ question: 'q', by: 'Anna' });
  assert.equal(polls.canEnd('9', 'Anna'), true);
  assert.equal(polls.canEnd('1', 'Ben'), true);   // Leader hat steamId 1
  assert.equal(polls.canEnd('9', 'Ben'), false);
});

test('view() liefert Zähler und Namen', () => {
  const { polls } = setup();
  polls.start({ question: 'q', options: ['a', 'b'], by: 'x' });
  polls.vote('1', 'Anna', 1);
  const v = polls.view();
  assert.deepEqual(v.active.options.map((o) => o.votes), [0, 1]);
  assert.deepEqual(v.active.options[1].voters, ['Anna']);
  assert.equal(v.limits.maxOptions, 6);
});

test('Neustart: aktive Umfrage und IDs bleiben erhalten', () => {
  const a = setup();
  a.polls.start({ question: 'q', by: 'x' }); a.polls.end();
  a.polls.start({ question: 'läuft', by: 'x' });
  const again = new Polls({ app: a.app, rust: a.rust });
  assert.equal(again.active.question, 'läuft');
  assert.ok(again.nextId > again.active.id);
});
