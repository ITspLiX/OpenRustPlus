export async function adminUserView(users, steamNickname) {
  return Promise.all(users.map(async (user) => ({
    ...user,
    displayName: user.steamId ? await steamNickname(user.steamId) || user.username : user.username,
  })));
}
