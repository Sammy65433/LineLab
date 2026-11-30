// nflverse adapter skeleton. In production, a Python job would populate SQLite from nflreadr.
export const nflverseAdapter = {
  async listPlayers(q='') { return null; },
  async getPlayer(id) { return null; },
  async getGameLogs(playerId) { return null; },
  async getTeams() { return null; },
  async getSchedule(date) { return null; },
};
