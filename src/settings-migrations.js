export function migrateTrackedPlayerNotifications(appData, settings) {
  if (appData.trackedPlayerNotificationsVersion >= 1) return false;
  settings.announce ||= {};
  settings.announce.track = { ...settings.announce.track, chat: true, discord: true };
  appData.trackedPlayerNotificationsVersion = 1;
  return true;
}
