import test from 'node:test';
import assert from 'node:assert/strict';
import { findLaunchSite, isLaunchSiteToken, LAUNCH_SITE_CALLOUTS, launchSiteCalloutWorldPosition, shouldShowLaunchSiteCallouts } from '../public/map-callouts.js';

test('Launch Site token matching accepts Rust+ and monument token variants', () => {
  assert.equal(isLaunchSiteToken('launchsite'), true);
  assert.equal(isLaunchSiteToken('launch_site_display_name'), true);
  assert.equal(isLaunchSiteToken('launch_site_1'), true);
  assert.equal(isLaunchSiteToken('airfield_display_name'), false);
  assert.equal(findLaunchSite([{ token: 'airfield_display_name' }, { token: 'launchsite', x: 1, y: 2 }]).x, 1);
});

test('Launch Site callouts are separate map labels with normalized anchors', () => {
  assert.equal(LAUNCH_SITE_CALLOUTS.length, 26);
  assert.ok(LAUNCH_SITE_CALLOUTS.some(({ text }) => text === 'WEST\nENTRANCE'));
  assert.ok(LAUNCH_SITE_CALLOUTS.some(({ text }) => text === 'MAIN\nBUILDING'));
  assert.ok(LAUNCH_SITE_CALLOUTS.every(({ x, y }) => x >= 0 && x <= 1 && y >= 0 && y <= 1));
  const westEntrance = LAUNCH_SITE_CALLOUTS.find(({ text }) => text === 'WEST\nENTRANCE');
  assert.deepEqual({ text: westEntrance.text, x: westEntrance.x, y: westEntrance.y }, { text: 'WEST\nENTRANCE', x: 228 / 640, y: 26 / 360 });
  const position = launchSiteCalloutWorldPosition({ x: 1000, y: 2000 }, westEntrance);
  assert.deepEqual(position, {
    x: 1000 + (228 / 640 - 0.5) * 350,
    y: 2000 + (0.5 - 26 / 360) * 345,
  });
  const mainTower = LAUNCH_SITE_CALLOUTS.find(({ text }) => text === 'MAIN\nTOWER');
  const eastSilo = LAUNCH_SITE_CALLOUTS.find(({ text }) => text === 'EAST\nSINGLE SILO');
  const northwest = launchSiteCalloutWorldPosition({ x: 1000, y: 2000 }, mainTower);
  const southeast = launchSiteCalloutWorldPosition({ x: 1000, y: 2000 }, eastSilo);
  assert.ok(southeast.x - northwest.x < 300, 'callout spread fits the marked site width');
  assert.ok(southeast.y < northwest.y, 'east-side labels remain above the southern tower labels');
  assert.equal(launchSiteCalloutWorldPosition(null, { x: .5, y: .5 }), null);
});

test('Launch Site callouts appear on close zoom without a nearby teammate', () => {
  assert.equal(shouldShowLaunchSiteCallouts(1, 0), false);
  assert.equal(shouldShowLaunchSiteCallouts(9.99), false);
  assert.equal(shouldShowLaunchSiteCallouts(10), true);
});

test('proximity does not make the callouts appear before close zoom', () => {
  assert.equal(shouldShowLaunchSiteCallouts(6), false);
  assert.equal(shouldShowLaunchSiteCallouts(10), true);
});
