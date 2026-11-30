const TEAMS = [
  {id:'ARI',name:'Arizona Cardinals',abbr:'ARI'},{id:'ATL',name:'Atlanta Falcons',abbr:'ATL'},
  {id:'BAL',name:'Baltimore Ravens',abbr:'BAL'},{id:'BUF',name:'Buffalo Bills',abbr:'BUF'},
  {id:'CAR',name:'Carolina Panthers',abbr:'CAR'},{id:'CHI',name:'Chicago Bears',abbr:'CHI'},
  {id:'CIN',name:'Cincinnati Bengals',abbr:'CIN'},{id:'CLE',name:'Cleveland Browns',abbr:'CLE'},
  {id:'DAL',name:'Dallas Cowboys',abbr:'DAL'},{id:'DEN',name:'Denver Broncos',abbr:'DEN'},
  {id:'DET',name:'Detroit Lions',abbr:'DET'},{id:'GB',name:'Green Bay Packers',abbr:'GB'},
  {id:'HOU',name:'Houston Texans',abbr:'HOU'},{id:'IND',name:'Indianapolis Colts',abbr:'IND'},
  {id:'JAX',name:'Jacksonville Jaguars',abbr:'JAX'},{id:'KC',name:'Kansas City Chiefs',abbr:'KC'},
  {id:'LV',name:'Las Vegas Raiders',abbr:'LV'},{id:'LAC',name:'Los Angeles Chargers',abbr:'LAC'},
  {id:'LAR',name:'Los Angeles Rams',abbr:'LAR'},{id:'MIA',name:'Miami Dolphins',abbr:'MIA'},
  {id:'MIN',name:'Minnesota Vikings',abbr:'MIN'},{id:'NE',name:'New England Patriots',abbr:'NE'},
  {id:'NO',name:'New Orleans Saints',abbr:'NO'},{id:'NYG',name:'New York Giants',abbr:'NYG'},
  {id:'NYJ',name:'New York Jets',abbr:'NYJ'},{id:'PHI',name:'Philadelphia Eagles',abbr:'PHI'},
  {id:'PIT',name:'Pittsburgh Steelers',abbr:'PIT'},{id:'SF',name:'San Francisco 49ers',abbr:'SF'},
  {id:'SEA',name:'Seattle Seahawks',abbr:'SEA'},{id:'TB',name:'Tampa Bay Buccaneers',abbr:'TB'},
  {id:'TEN',name:'Tennessee Titans',abbr:'TEN'},{id:'WAS',name:'Washington Commanders',abbr:'WAS'},
];

const CURATED = [
  {id:'nfl-mahomes',name:'Patrick Mahomes',team:'KC',position:'QB',type:'QB',base:{pass:285,rush:20,snaps:65}},
  {id:'nfl-allen',name:'Josh Allen',team:'BUF',position:'QB',type:'QB',base:{pass:260,rush:45,snaps:65}},
  {id:'nfl-hurts',name:'Jalen Hurts',team:'PHI',position:'QB',type:'QB',base:{pass:240,rush:50,snaps:65}},
  {id:'nfl-burrow',name:'Joe Burrow',team:'CIN',position:'QB',type:'QB',base:{pass:290,rush:10,snaps:65}},
  {id:'nfl-cmc',name:'Christian McCaffrey',team:'SF',position:'RB',type:'RB',base:{rush:85,rec:45,snaps:55}},
  {id:'nfl-henry',name:'Derrick Henry',team:'BAL',position:'RB',type:'RB',base:{rush:95,rec:15,snaps:45}},
  {id:'nfl-saquon',name:'Saquon Barkley',team:'PHI',position:'RB',type:'RB',base:{rush:90,rec:30,snaps:50}},
  {id:'nfl-jefferson',name:'Justin Jefferson',team:'MIN',position:'WR',type:'WR',base:{rec:95,snaps:60}},
  {id:'nfl-tyreek',name:'Tyreek Hill',team:'MIA',position:'WR',type:'WR',base:{rec:85,snaps:55}},
  {id:'nfl-cee',name:'CeeDee Lamb',team:'DAL',position:'WR',type:'WR',base:{rec:90,snaps:60}},
];

const FIRST = ['Patrick','Josh','Joe','Jalen','Christian','Derrick','Saquon','Justin','Tyreek','CeeDee','Travis','Stefon','Davante','Cooper','Amon-Ra','Ja\'Marr','Garrett','Micah','Nick','T.J.','Myles','Maxx','Chris','Trent','Lamar','Aaron','Justin','Jordan','Bryce','C.J.'];
const LAST = ['Mahomes','Allen','Burrow','Hurts','McCaffrey','Henry','Barkley','Jefferson','Hill','Lamb','Kelce','Diggs','Adams','Kupp','St. Brown','Chase','Wilson','Parsons','Bosa','Watt','Garrett','Crosby','Jones','Williams','Jackson','Rodgers','Herbert','Love','Young','Stroud'];

function baseForType(type, i) {
  if (type==='QB') return {pass:230 + i*10, rush:15 + i*5, snaps:62};
  if (type==='RB') return {rush:70 + i*5, rec:25 + i*3, snaps:48};
  if (type==='WR') return {rec:70 + i*5, snaps:55};
  return {rec:40, snaps:40};
}

const curatedTeams = new Set(CURATED.map(p=>p.team));
const SYNTHETIC = [];
let idx = 0;
for (const t of TEAMS) {
  if (curatedTeams.has(t.id)) continue;
  const types = ['QB','RB','RB','WR','WR'];
  for (let i=0;i<5;i++) {
    const type = types[i];
    const pos = type;
    const name = `${FIRST[(idx*3)%FIRST.length]} ${LAST[(idx*5)%LAST.length]}`;
    idx++;
    SYNTHETIC.push({ id:`nfl-${t.id.toLowerCase()}-${i}`, name, team:t.id, position:pos, type, base: baseForType(type, i) });
  }
}
const PLAYERS = CURATED.concat(SYNTHETIC);

function rng(seed){let s=seed>>>0;return()=>{s=(s*1664525+1013904223)>>>0;return s/4294967296;};}

const defenseStrength = {};
for (const t of TEAMS) {
  const r = rng(t.id.charCodeAt(0)*99);
  defenseStrength[t.id] = 0.85 + r()*0.3;
}

export function generateLogs(player) {
  const r = rng(player.id.split('').reduce((a,c)=>a+c.charCodeAt(0),0));
  const logs = [];
  const today = new Date();
  for (let w=0; w<17; w++) {
    const d = new Date(today);
    // align to Sunday: offset to last Sunday then back by weeks
    const day = today.getDay(); // 0=Sun
    const toSunday = day === 0 ? 0 : day; // days since Sunday
    d.setDate(d.getDate() - (toSunday + w*7));
    const opp = TEAMS[Math.floor(r()*TEAMS.length)];
    if (opp.id === player.team) continue;
    const homeAway = r()>0.5?'home':'away';
    const def = defenseStrength[opp.id];
    const snaps = Math.max(5, Math.round(player.base.snaps + (r()-0.5)*15));
    const dnp = r() < 0.05;
    if (dnp) {
      logs.push({gameId:`${player.id}-w${w}`, date:d.toISOString().slice(0,10), week:17-w, opponent:opp.id, homeAway, snaps:0, passYards:0, rushYards:0, recYards:0, passRushYards:0, passTD:0, rushTD:0, recTD:0, dnp:true});
      continue;
    }
    const lowSnap = snaps < 15;
    let pass=0, rush=0, rec=0;
    if (player.type==='QB') {
      pass = lowSnap?0:Math.max(0, Math.round(player.base.pass*def*(homeAway==='home'?1.03:0.97)+(r()-0.5)*80));
      rush = lowSnap?0:Math.max(0, Math.round(player.base.rush*(homeAway==='home'?1.03:0.97)+(r()-0.5)*30));
    } else if (player.type==='RB') {
      rush = lowSnap?0:Math.max(0, Math.round(player.base.rush*def*(homeAway==='home'?1.03:0.97)+(r()-0.5)*40));
      rec = lowSnap?0:Math.max(0, Math.round(player.base.rec*def+(r()-0.5)*25));
    } else {
      rec = lowSnap?0:Math.max(0, Math.round(player.base.rec*def*(homeAway==='home'?1.03:0.97)+(r()-0.5)*40));
    }
    const passRush = pass + rush;
    const passTD = player.type==='QB' ? (lowSnap?0:Math.round(r()*1.5+0.3)) : 0;
    const rushTD = (player.type==='RB'||player.type==='QB') ? (lowSnap?0:Math.round(r()*0.6)) : 0;
    const recTD = (player.type==='WR'||player.type==='RB') ? (lowSnap?0:Math.round(r()*0.5)) : 0;
    logs.push({gameId:`${player.id}-w${w}`, date:d.toISOString().slice(0,10), week:17-w, opponent:opp.id, homeAway, snaps, passYards:pass, rushYards:rush, recYards:rec, passRushYards:passRush, passTD, rushTD, recTD, dnp:false});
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

export const nflMockAdapter = {
  sport: 'NFL',
  async listPlayers(query='') {
    const q = query.toLowerCase();
    return PLAYERS.filter(p=>!q || p.name.toLowerCase().includes(q) || p.team.toLowerCase().includes(q))
      .map(p=>({id:p.id, name:p.name, team:p.team, position:p.position}));
  },
  async getPlayer(id) {
    const p = PLAYERS.find(x=>x.id===id);
    if (!p) return null;
    return {id:p.id, name:p.name, team:p.team, position:p.position, sport:'NFL'};
  },
  async getGameLogs(playerId) { return logsFor(playerId); },
  async getTeams() { return TEAMS; },
  async getRoster(team) { return (await this.listPlayers('')).filter(p => p.team === team); },
  async getSchedule(date) {
    const games = [];
    const list = [...TEAMS];
    for (let i=0;i<list.length-1;i+=2) {
      games.push({id:`nfl-game-${date}-${i}`, sport:'NFL', date, homeTeam:list[i].id, awayTeam:list[i+1].id, status:'scheduled'});
    }
    return games;
  },
  getDefenseStrength() { return defenseStrength; },
};
export { TEAMS as NFL_TEAMS, PLAYERS as NFL_PLAYERS };
