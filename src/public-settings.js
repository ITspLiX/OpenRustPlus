export function publicSettings({ rustmapsApiKey = '', discordWebhook = '', discordBotToken = '', steamWebApiKey = '', ...settings }) {
  const { discordBotConfigured, discordOAuthClientSecret, ...safeSettings } = settings;
  return { ...safeSettings, rustmapsKeySet: !!rustmapsApiKey, discordWebhookSet: !!discordWebhook, discordBotTokenSet: !!discordBotToken, steamWebApiKeySet: !!steamWebApiKey };
}
