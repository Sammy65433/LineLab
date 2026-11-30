import { NBA_ROSTERS } from '../../data/nbaRosters.js';
// Mock NBA adapter generating realistic game logs offline.
const TEAMS = [
  {id:'ATL',name:'Atlanta Hawks',abbr:'ATL'},{id:'BOS',name:'Boston Celtics',abbr:'BOS'},
  {id:'BKN',name:'Brooklyn Nets',abbr:'BKN'},{id:'CHA',name:'Charlotte Hornets',abbr:'CHA'},
  {id:'CHI',name:'Chicago Bulls',abbr:'CHI'},{id:'CLE',name:'Cleveland Cavaliers',abbr:'CLE'},
  {id:'DAL',name:'Dallas Mavericks',abbr:'DAL'},{id:'DEN',name:'Denver Nuggets',abbr:'DEN'},
  {id:'DET',name:'Detroit Pistons',abbr:'DET'},{id:'GSW',name:'Golden State Warriors',abbr:'GSW'},
  {id:'HOU',name:'Houston Rockets',abbr:'HOU'},{id:'IND',name:'Indiana Pacers',abbr:'IND'},
  {id:'LAC',name:'LA Clippers',abbr:'LAC'},{id:'LAL',name:'Los Angeles Lakers',abbr:'LAL'},
  {id:'MEM',name:'Memphis Grizzlies',abbr:'MEM'},{id:'MIA',name:'Miami Heat',abbr:'MIA'},
  {id:'MIL',name:'Milwaukee Bucks',abbr:'MIL'},{id:'MIN',name:'Minnesota Timberwolves',abbr:'MIN'},
  {id:'NOP',name:'New Orleans Pelicans',abbr:'NOP'},{id:'NYK',name:'New York Knicks',abbr:'NYK'},
  {id:'OKC',name:'Oklahoma City Thunder',abbr:'OKC'},{id:'ORL',name:'Orlando Magic',abbr:'ORL'},
  {id:'PHI',name:'Philadelphia 76ers',abbr:'PHI'},{id:'PHX',name:'Phoenix Suns',abbr:'PHX'},
  {id:'POR',name:'Portland Trail Blazers',abbr:'POR'},{id:'SAC',name:'Sacramento Kings',abbr:'SAC'},
  {id:'SAS',name:'San Antonio Spurs',abbr:'SAS'},{id:'TOR',name:'Toronto Raptors',abbr:'TOR'},
  {id:'UTA',name:'Utah Jazz',abbr:'UTA'},{id:'WAS',name:'Washington Wizards',abbr:'WAS'},
];

const FIRST = ['James','John','Robert','Michael','William','David','Richard','Joseph','Thomas','Charles','Chris','Kevin','Anthony','Marcus','Jordan','Tyler','Aaron','Darius','DeAndre','Jaylen','Brandon','Kyle','Eric','Justin','Nicolas','Victor','Shai','Luka','Jayson','Devin','Trae','Donovan','Zach','Cade','Paolo','Chet','Jalen','Scottie','Franz','Evan'];
const LAST = ['Smith','Johnson','Williams','Brown','Jones','Garcia','Miller','Davis','Rodriguez','Martinez','Hernandez','Lopez','Gonzalez','Wilson','Anderson','Thomas','Taylor','Moore','Jackson','Martin','Lee','Perez','Thompson','White','Harris','Sanchez','Clark','Ramirez','Lewis','Robinson','Walker','Young','Allen','King','Wright','Scott','Torres','Nguyen','Hill','Flores'];

const POSITIONS = ['PG','SG','SF','PF','C'];
function baseForPos(pos, i) {
  const profiles = {
    PG: {pts:18,reb:4,ast:7,min:32},
    SG: {pts:17,reb:4,ast:3,min:30},
    SF: {pts:16,reb:5,ast:3,min:30},
    PF: {pts:14,reb:7,ast:2,min:28},
    C:  {pts:12,reb:9,ast:2,min:26},
  };
  const b = profiles[pos];
  // star bump for first player
  if (i===0) { b.pts+=8; b.reb+=3; b.ast+=2; b.min+=4; }
  if (i===1) { b.pts+=4; b.reb+=1; b.ast+=1; b.min+=2; }
  return b;
}

// Curated real players for 8 teams
const PLAYERS = [];
for (const [team, roster] of Object.entries(NBA_ROSTERS)) {
  roster.forEach((r, i) => {
    PLAYERS.push({
      id: `nba-${team.toLowerCase()}-${i}`,
      name: r.name,
      team,
      position: r.pos,
      base: r.base,
    });
  });
}

// deterministic rng
function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s*1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

const defenseStrength = {};
for (const t of TEAMS) {
  const r = rng(t.id.charCodeAt(0)*100 + t.id.charCodeAt(1));
  defenseStrength[t.id] = 0.85 + r()*0.3;
}

export function generateLogs(player) {
  const r = rng(player.id.split('').reduce((a,c)=>a+c.charCodeAt(0),0));
  const logs = [];
  const today = new Date();
  let cursor = new Date(today);
  cursor.setDate(cursor.getDate() - 1);
  let count = 0;
  while (count < 45) {
    cursor.setDate(cursor.getDate() - (1 + Math.floor(r()*2)));
    if (cursor < new Date(today.getTime() - 120*86400000)) break;
    const opp = TEAMS[Math.floor(r()*TEAMS.length)];
    if (opp.id === player.team) continue;
    const homeAway = r() > 0.5 ? 'home' : 'away';
    const def = defenseStrength[opp.id];
    const minBase = player.base.min;
    const minutes = Math.max(8, Math.round(minBase + (r()-0.5)*8));
    const dnp = r() < 0.04;
    if (dnp) {
      logs.push({ gameId: `${player.id}-${count}`, date: cursor.toISOString().slice(0,10), opponent: opp.id, homeAway, minutes: 0, points:0, rebounds:0, assists:0, pra:0, dnp:true });
      count++; continue;
    }
    const lowMin = r() < 0.08;
    const mins = lowMin ? Math.round(4 + r()*8) : minutes;
    const factor = def * (homeAway==='home'?1.03:0.97);
    const pts = Math.max(0, Math.round(player.base.pts * factor + (r()-0.5)*10));
    const reb = Math.max(0, Math.round(player.base.reb * factor + (r()-0.5)*4));
    const ast = Math.max(0, Math.round(player.base.ast * factor + (r()-0.5)*4));
    const pra = pts + reb + ast;
    logs.push({ gameId: `${player.id}-${count}`, date: cursor.toISOString().slice(0,10), opponent: opp.id, homeAway, minutes: mins, points: pts, rebounds: reb, assists: ast, pra, dnp:false });
    count++;
  }
  logs.sort((a,b)=> b.date.localeCompare(a.date));
  return logs;
}

const logCache = new Map();
function logsFor(playerId) {
  if (logCache.has(playerId)) return logCache.get(playerId);
  const p = PLAYERS.find(x=>x.id===playerId);
  if (!p) return [];
  const logs = generateLogs(p);
  logCache.set(playerId, logs);
  return logs;
}

export const nbaMockAdapter = {
  sport: 'NBA',
  async listPlayers(query='') {
    const q = query.toLowerCase();
    return PLAYERS.filter(p=>!q || p.name.toLowerCase().includes(q) || p.team.toLowerCase().includes(q))
      .map(p=>({id:p.id, name:p.name, team:p.team, position:p.position}));
  },
  async getPlayer(id) {
    const p = PLAYERS.find(x=>x.id===id);
    if (!p) return null;
    return {id:p.id, name:p.name, team:p.team, position:p.position, sport:'NBA'};
  },
  async getGameLogs(playerId) { return logsFor(playerId); },
  async getTeams() { return TEAMS; },
  async getRoster(team) { return (await this.listPlayers('')).filter(p => p.team === team); },
  async getSchedule(date) {
    const games = [];
    const list = [...TEAMS];
    for (let i=0;i<list.length-1;i+=2) {
      games.push({id:`nba-game-${date}-${i}`, sport:'NBA', date, homeTeam:list[i].id, awayTeam:list[i+1].id, status:'scheduled'});
    }
    return games;
  },
  getDefenseStrength() { return defenseStrength; },
};
export { TEAMS as NBA_TEAMS, PLAYERS as NBA_PLAYERS, defenseStrength as NBA_DEFENSE };
