import React, { useState, useEffect, useMemo } from 'react';
import { api } from './api.js';

const NBA_STATS = ['points','rebounds','assists','pra'];
const NFL_STATS = ['passYards','rushYards','recYards','passRushYards','rushRecYards','anytimeTD'];

const DEFAULT_LINES = {
  points:[15,20,25,30], rebounds:[5,8,10,12], assists:[5,8,10,12], pra:[30,35,40,45],
  passYards:[200,250,300,350], rushYards:[30,50,70,90], recYards:[30,50,70,90], passRushYards:[250,300,350,400],
};
function fmtDate(d) { if (!d) return ''; const dt = new Date(d + 'T12:00:00'); return dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }); }
function todayET() { return new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' }); }
const STAT_LABEL = {
  points:'Points', rebounds:'Rebounds', assists:'Assists', pra:'PRA',
  passYards:'Pass Yards', rushYards:'Rush Yards', recYards:'Rec Yards', passRushYards:'Pass+Rush Yards', rushRecYards:'Rush+Rec Yards', anytimeTD:'Anytime TD',
};

function HitBadge({ pct }) {
  const cls = pct >= 0.6 ? 'hit-high' : pct >= 0.4 ? 'hit-mid' : 'hit-low';
  return <span className={`badge ${cls}`}>{(pct*100).toFixed(0)}%</span>;
}

export default function App() {
  const [showWelcome, setShowWelcome] = useState(true);
  const [welcomeSlide, setWelcomeSlide] = useState(0);
  useEffect(() => { if (!showWelcome) return; const t = setInterval(() => setWelcomeSlide(s => (s+1)%11), 5000); return () => clearInterval(t); }, [showWelcome]);
  const [showTour, setShowTour] = useState(false);
  const [boardTeamFilter, setBoardTeamFilter] = useState('');
  const [boardGameFilter, setBoardGameFilter] = useState('');
  const [boardDate, setBoardDate] = useState(new Date().toLocaleDateString('en-CA'));
  const [sport, setSport] = useState('NBA');
  const [view, setView] = useState('board');
  useEffect(() => { setView('board'); }, [sport]);
  const [source, setSource] = useState('');
  useEffect(() => { fetch('/api/source').then(r=>r.json()).then(d=>setSource(d.nba || 'unknown')).catch(()=>{}); }, []);
  if (showWelcome) {
    return (
      <div style={{position:'fixed',inset:0,background:'radial-gradient(ellipse at center, #1e1b4b 0%, #0b1020 100%)',display:'flex',alignItems:'center',justifyContent:'center',zIndex:9999,overflow:'auto'}}>
        <div style={{textAlign:'center',maxWidth:480,padding:24}}>
          <img src='/Logo2.png' alt='LineLab' style={{maxWidth:140,marginBottom:12}} />
          <h1 style={{fontSize:34,background:'linear-gradient(90deg,#22d3ee,#8b5cf6,#ec4899,#f59e0b)',WebkitBackgroundClip:'text',backgroundClip:'text',color:'transparent',marginBottom:12}}>LineLab</h1>
          <p style={{color:'#a5b4fc',fontSize:18,marginBottom:24}}>AI-powered prop research for NBA & NFL. Hit rates, predictions, value flags, and daily boards — all in one place.</p>
          <div style={{marginBottom:24,position:'relative',maxWidth:700,margin:'0 auto 24px',minHeight:400,background:'linear-gradient(135deg, rgba(99,102,241,0.15) 0%, rgba(139,92,246,0.1) 50%, rgba(236,72,153,0.1) 100%)',borderRadius:20,padding:16,boxShadow:'0 20px 60px rgba(0,0,0,0.5), inset 0 0 40px rgba(99,102,241,0.1)'}}>
            {['NbaComic1.webp','NbaComic2.webp','NbaComiclogo.jpg','NbaComic3.jpg','NbaComic4.jpg','NbaComic5.jpg','NbaComic6.jpg','NbaComic7.jpg','NbaComic8.jpg','NbaComic9.jpg','NbaComic10.jpg','NbaComic11.jpg'].map((img,i) => (
              <img key={i} src={'/' + img} alt='' style={{width:'100%',maxHeight:380,objectFit:'contain',borderRadius:12,boxShadow:'0 8px 24px rgba(0,0,0,0.4)',position: i===0?'relative':'absolute',top:0,left:0,opacity: i === welcomeSlide ? 1 : 0,transition:'opacity 1s ease-in-out'}} />
            ))}
            <div style={{display:'flex',justifyContent:'center',gap:6,marginTop:12}}>
              {Array.from({length:11}).map((_,i) => (
                <button key={i} onClick={()=>setWelcomeSlide(i)} style={{width:8,height:8,borderRadius:'50%',border:'none',background: i===welcomeSlide?'#8b5cf6':'#475569',cursor:'pointer',padding:0}} />
              ))}
            </div>
          </div>
          <button onClick={()=>setShowWelcome(false)} style={{padding:'12px 32px',fontSize:16,borderRadius:12,border:'none',background:'linear-gradient(90deg,#6366f1,#8b5cf6,#ec4899)',color:'#fff',cursor:'pointer',boxShadow:'0 0 30px rgba(99,102,241,0.6)'}}>
            Enter LineLab
          </button>
          <div style={{marginTop:24,fontSize:12,color:'#64748b'}}>Data source: ESPN live · Estimated, not guaranteed</div>
        </div>
      </div>
    );
  }
  if (showTour) {
    return (
      <div onClick={()=>setShowTour(false)} style={{position:'fixed',inset:0,background:'rgba(0,0,0,0.8)',display:'flex',alignItems:'center',justifyContent:'center',zIndex:9999,overflow:'auto'}}>
        <div onClick={e=>e.stopPropagation()} style={{background:'linear-gradient(135deg, rgba(30,27,75,0.9) 0%, rgba(49,46,129,0.9) 50%, rgba(76,29,149,0.9) 100%), url(/NbaComic4.jpg) center/cover',borderRadius:16,padding:32,maxWidth:500,maxHeight:'80vh',overflow:'auto',color:'#fff',margin:20,boxShadow:'0 20px 60px rgba(0,0,0,0.5)'}}>
          <h2>Quick Tour</h2>
          <ol style={{lineHeight:2}}>
            <li><strong>Sidebar:</strong> Switch between NBA/NFL and views (Daily Board, Player, Teams, Notes, Kalshi, Cheatsheet, EV, Learn).</li>
            <li><strong>Daily Board:</strong> Browse props grouped by sport and team. Filter by team/player. Sort by hit rate or edge. Real sportsbook odds (SharpAPI).</li>
            <li><strong>Player:</strong> Pick a player, stat, and alternate lines. See hit rates, game log chart, opponent ranks, head-to-head, and predictions.</li>
            <li><strong>Teams:</strong> View top players by minutes with PPG/RPG/APG/PRA and team offense/defense ranks.</li>
            <li><strong>Predictions:</strong> Enter a line and get projected stat + over probability. Positive edge = value. EV = expected value per $100.</li>
            <li><strong>Cheatsheet:</strong> Props grouped by hit rate (100%, 80%+, etc.) with team logos and headshots.</li>
            <li><strong>EV:</strong> Positive expected value bets separated by NBA and NFL.</li>
            <li><strong>Kalshi:</strong> Live prediction market prices for NBA/NFL games.</li>
            <li><strong>Notes:</strong> Sync notes via kashi.io.</li>
            <li><strong>Learn:</strong> Sports betting data concepts and math.</li>
          </ol>
          <button onClick={()=>setShowTour(false)} style={{marginTop:16,padding:'8px 20px',borderRadius:8,border:'none',background:'linear-gradient(90deg,#6366f1,#8b5cf6)',color:'#fff',cursor:'pointer'}}>Close</button>
        </div>
      </div>
    );
  }
  return (
    <div className="app" style={{display:'flex',gap:16,flexWrap:'wrap'}}>
      <aside style={{width:200,flexShrink:0,minWidth:180}} className="sidebar">
        <h1>LineLab</h1>
        <span className="muted" style={{fontSize:12}}>Data source: {source || 'unknown'}</span>
        {source && source.includes('bundled') && (
          <div style={{background:'#7f1d1d',color:'#fecaca',padding:'6px 10px',borderRadius:6,fontSize:12,marginTop:6}}>
            Offline mode.
          </div>
        )}
        <div style={{display:'flex',gap:6,marginTop:12}}>
          <button className={sport==='NBA'?'active':''} onClick={()=>setSport('NBA')}>NBA</button>
          <button className={sport==='NFL'?'active':''} onClick={()=>setSport('NFL')}>NFL</button>
        </div>
        <nav style={{display:'flex',flexDirection:'column',gap:6,marginTop:12}}>
          <button className={view==='board'?'active':''} onClick={()=>setView('board')}>📊 Daily Board</button>
          <button className={view==='player'?'active':''} onClick={()=>setView('player')}>🏀 Player</button>
          <button className={view==='teams'?'active':''} onClick={()=>setView('teams')}>👥 Teams</button>
          <button className={view==='notes'?'active':''} onClick={()=>setView('notes')}>📝 Notes</button>
          <button className={view==='kalshi'?'active':''} onClick={()=>setView('kalshi')}>📈 Kalshi</button>
          <button className={view==='cheatsheet'?'active':''} onClick={()=>setView('cheatsheet')}>📋 Cheatsheet</button>
          <button className={view==='ev'?'active':''} onClick={()=>setView('ev')}>💰 EV</button>
          <button className={view==='learn'?'active':''} onClick={()=>setView('learn')}>📚 Learn</button>
          <button className={view==='games'?'active':''} onClick={()=>setView('games')}>📅 Games</button>
          <button onClick={()=>setShowTour(true)}>🗺️ Tour</button>
        </nav>
      </aside>
      <main style={{flex:1,minWidth:0}}>
        {view==='player' ? <PlayerPage sport={sport} /> : view==='board' ? <BoardPage key={boardTeamFilter + boardGameFilter + sport} sport={sport} initialTeam={boardTeamFilter} initialGame={boardGameFilter} initialDate={boardDate} /> : view==='teams' ? <TeamsPage sport={sport} /> : view==='notes' ? <NotesPage /> : view==='kalshi' ? <KalshiPage /> : view==='cheatsheet' ? <CheatsheetPage sport={sport} /> : view==='ev' ? <EVPage /> : view==='learn' ? <LearnPage /> : view==='games' ? <GamesPage setSport={setSport} setBoardTeamFilter={setBoardTeamFilter} setBoardGameFilter={setBoardGameFilter} setBoardDate={setBoardDate} setView={setView} /> : <TeamsPage sport={sport} />}
      </main>
    </div>
  );
}

function PlayerPage({ sport: sportProp }) {
  const [sport, setSport] = useState(sportProp || 'NBA');
  useEffect(() => { setSport(sportProp || 'NBA'); }, [sportProp]);
  const [query, setQuery] = useState('');
  const [players, setPlayers] = useState([]);
  const [playerId, setPlayerId] = useState('');
  const [playerFilter, setPlayerFilter] = useState('');
  const [teamFilter, setTeamFilter] = useState('');
  const [limit, setLimit] = useState(20);
  const [stat, setStat] = useState('points');
  const [minMinutes, setMinMinutes] = useState(15);
  const [teamCode, setTeamCode] = useState('');
  const [nextGame, setNextGame] = useState(null);
  const [teamRank, setTeamRank] = useState(null);
  const [oppRank, setOppRank] = useState(null);
  const [oppRanks, setOppRanks] = useState(null);
  const [posRanks, setPosRanks] = useState(null);
  const [lines, setLines] = useState(DEFAULT_LINES['points']);
  const [lineInput, setLineInput] = useState('');
  const [windows, setWindows] = useState([15,10,5]);
  const [hrData, setHrData] = useState(null);
  const [logs, setLogs] = useState([]);
  const [splits, setSplits] = useState(null);
  const [selectedLine, setSelectedLine] = useState(25);
  const [homeAway, setHomeAway] = useState('home');
  const [opponent, setOpponent] = useState('');
  const [pred, setPred] = useState(null);
  const [odds, setOdds] = useState('');
  const [showCalc, setShowCalc] = useState(false);
  useEffect(() => { if (playerId && selectedLine) loadSplits(selectedLine); }, [selectedLine, playerId]);
  const [opponentToggle, setOpponentToggle] = useState('player');

  const stats = sport === 'NBA' ? NBA_STATS : NFL_STATS;

  useEffect(() => { setStat(stats[0]); setMinMinutes(sport==='NBA'?15:10); setLines(DEFAULT_LINES[stats[0]] || [15,20,25,30]); setSelectedLine((DEFAULT_LINES[stats[0]] || [15,20,25,30])[0]); }, [sport]);
  useEffect(() => {
    api.players(sport, query).then(d => setPlayers(d.players)).catch(()=>{});
  }, [sport, query]);

  useEffect(() => {
    if (!playerId) return;
    api.logs(sport, playerId, minMinutes).then(d => setLogs(d.logs)).catch(()=>{});
    const p = players.find(x => x.id === playerId);
    if (p) setTeamCode(p.team);
  }, [sport, playerId, minMinutes, players]);

  useEffect(() => {
    if (!teamCode) return;
    api.nextGame(sport, teamCode, todayET()).then(d => {
      setNextGame(d);
      if (d && d.opponent) setOpponent(d.opponent);
      if (d && d.homeAway) setHomeAway(d.homeAway);
    }).catch(()=>{});
    api.ranks(sport, sport==='NBA'?'points':'passRushYards', minMinutes).then(d => {
      const r = d.teams.find(t => t.team === teamCode);
      setTeamRank(r || null);
    }).catch(()=>{});
  }, [sport, teamCode, minMinutes]);

  useEffect(() => {
    if (!opponent) return;
    const stats = sport === 'NBA' ? NBA_STATS : NFL_STATS;
    Promise.all(stats.map(st => api.ranks(sport, st, minMinutes).then(d => ({stat: st, rank: d.teams.find(t => t.team === opponent)})))).then(results => {
      setOppRanks(results);
      const r = results.find(x => x.stat === (sport==='NBA'?'points':'passRushYards'))?.rank;
      setOppRank(r || null);
    }).catch(()=>{});
  }, [sport, opponent, minMinutes]);

  useEffect(() => {
    api.positionRanks(sport, stat, minMinutes).then(setPosRanks).catch(()=>setPosRanks(null));
  }, [sport, stat, minMinutes]);

  const loadHitRates = async () => {
    if (!playerId) return;
    const d = await api.hitrates(sport, playerId, stat, lines, windows, minMinutes);
    setHrData(d);
  };

  const loadSplits = async (line) => {
    if (!playerId) return;
    const d = await api.splits(sport, playerId, stat, line, minMinutes, opponent || undefined);
    setSplits(d);
  };

  const loadPred = async (line) => {
    if (!playerId) return;
    const d = await api.prediction(sport, playerId, stat, line, minMinutes, homeAway, opponent || undefined, odds || undefined, nextGame?.date);
    setPred(d);
  };

  useEffect(() => { if (playerId) loadHitRates(); }, [playerId, stat, lines.join(','), minMinutes]);

  const addLine = () => {
    const n = Number(lineInput);
    if (!isNaN(n) && !lines.includes(n)) { setLines([...lines, n].sort((a,b)=>a-b)); }
    setLineInput('');
  };

  const hitColor = (pct) => pct >= .6 ? 'var(--green)' : pct >= .4 ? 'var(--amber)' : 'var(--red)';

  // chart data: last 15 eligible+ineligible? show all recent 15 games
  const chartGames = logs.slice(0,15).reverse();

  const playerPos = players.find(p=>p.id===playerId)?.position;
  const pBucket = posBucketClient(playerPos, sport);
  const oppPosRank = (pBucket && opponent)
    ? (posRanks?.positions?.[pBucket] || []).find(t => t.team === opponent)
    : null;

  return (
    <div>
      <div className="panel">
        <div className="row">
          <label>Sport</label>
          <select value={sport} onChange={e=>{setSport(e.target.value); setPlayerId('');}}>
            <option value="NBA">NBA</option>
            <option value="NFL">NFL</option>
          </select>
          <label>Player</label>
          <input placeholder="search" value={query} onChange={e=>setQuery(e.target.value)} />
          <select value={teamFilter} onChange={e=>setTeamFilter(e.target.value)}>
            <option value="">All teams</option>
            {[...new Set(players.map(p=>p.team))].sort().map(t => <option key={t} value={t}>{t}</option>)}
          </select>
          <select value={playerId} onChange={e=>setPlayerId(e.target.value)}>
            <option value="">-- select --</option>
            {players.filter(p => !teamFilter || p.team === teamFilter).map(p => <option key={p.id} value={p.id}>{p.name} ({p.team}{p.position ? ' · ' + p.position : ''})</option>)}
          </select>
          <label>Stat</label>
          <select value={stat} onChange={e=>{setStat(e.target.value); setLines(DEFAULT_LINES[e.target.value] || lines);}}>
            {stats.map(s => <option key={s} value={s}>{STAT_LABEL[s]}</option>)}
          </select>
          <label>Min {sport==='NBA'?'minutes':'snaps'}</label>
          <input type="number" value={minMinutes} onChange={e=>setMinMinutes(Number(e.target.value))} style={{width:60}} />
        </div>
      </div>

      {playerId && (teamCode) && (
        <div className="panel">
          <div className="row">
            {players.find(p=>p.id===playerId)?.headshot && (
              <img src={players.find(p=>p.id===playerId).headshot} alt="" style={{width:64,height:64,borderRadius:8,objectFit:'cover'}} />
            )}
            <div className="card"><div className="muted">Team</div><div style={{fontWeight:700}}>{teamCode}</div></div>
            {nextGame && nextGame.game && (
              <div className="card"><div className="muted">Next game</div><div style={{fontWeight:700}}>{nextGame.homeAway === 'home' ? 'vs' : '@'} {nextGame.opponent}</div></div>
            )}
            {teamRank && (
              <>
                <div className="card"><div className="muted">Team off rank</div><div style={{fontWeight:700}}>#{teamRank.offensiveRank}</div></div>
                <div className="card"><div className="muted">Team def rank</div><div style={{fontWeight:700}}>#{teamRank.defensiveRank}</div></div>
                {sport === 'NFL' && teamRank.wins !== undefined && (
                  <div className="card"><div className="muted">Record</div><div style={{fontWeight:700}}>{teamRank.wins}-{teamRank.losses}</div></div>
                )}
              </>
            )}
            {oppRank && (
              <div className="card"><div className="muted">Opp def rank</div><div style={{fontWeight:700}}>#{oppRank.defensiveRank} ({oppRank.defAvgAllowed} allowed)</div></div>
            )}
            {oppPosRank && (
              <div className="card"><div className="muted">Opp rank vs {pBucket}</div><div style={{fontWeight:700}}>#{oppPosRank.rank} ({oppPosRank.avgAllowed} allowed)</div><div className="muted" style={{fontSize:10}}>{oppPosRank.games} games vs {pBucket}s</div></div>
            )}
            {oppRanks && (
              <div className="card" style={{minWidth:200}}>
                <div className="muted">Opponent def ranks</div>
                {oppRanks.map((r,i) => (
                  <div key={i} style={{fontSize:12}}>{STAT_LABEL[r.stat]}: #{r.rank?.defensiveRank ?? 'n/a'}</div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
      {playerId && (
        <>
          <div className="panel">
            <h3>Alternate Lines (over) — {STAT_LABEL[stat]}</h3>
            <div className="row" style={{marginBottom:8}}>
              <input placeholder="add line" value={lineInput} onChange={e=>setLineInput(e.target.value)} />
              <button onClick={addLine}>Add</button>
              <span className="muted">Enter lines like 15,20,25</span>
            </div>
            {hrData && (
              <table>
                <thead>
                  <tr>
                    <th>Line</th>
                    {windows.map(w => <th key={w}>L{w} (hits/games)</th>)}
                    {windows.map(w => <th key={w+'p'}>L{w} %</th>)}
                  </tr>
                </thead>
                <tbody>
                  {lines.map(line => (
                    <tr key={line}>
                      <td><strong>{line}+</strong></td>
                      {windows.map(w => {
                        const h = hrData.hitRates[line]?.[`L${w}`];
                        return <td key={w}>{h ? `${h.hits}/${h.games}` : '-'}</td>;
                      })}
                      {windows.map(w => {
                        const h = hrData.hitRates[line]?.[`L${w}`];
                        const pct = h && h.games ? h.hits/h.games : 0;
                        return <td key={w+'p'}>{h && h.games ? <HitBadge pct={pct} /> : <span className="muted">n/a</span>}</td>;
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            <div className="muted" style={{marginTop:8}}>Sample sizes shown. Games under {minMinutes} {sport==='NBA'?'minutes':'snaps'} excluded.</div>
          </div>

          <div className="panel">
            <h3>Game Log Bar Chart</h3>
            <div className="row" style={{marginBottom:8}}>
              <label>Line</label>
              <select value={selectedLine ?? lines[0]} onChange={e=>setSelectedLine(Number(e.target.value))}>
                {lines.map(l => <option key={l} value={l}>{l}+</option>)}
              </select>
            </div>
            <div className="bar-wrap">
              {chartGames.map((g, i) => {
                const v = statValueSafe(g, stat);
                const maxV = Math.max(...chartGames.map(x=>statValueSafe(x,stat)), 1);
                const h = Math.round((v / maxV) * 110);
                const line = selectedLine ?? lines[0];
                const lineTop = Math.round((1 - line / maxV) * 110);
                const below = v < line;
                return (
                  <div key={i} style={{display:'flex',flexDirection:'column',alignItems:'center'}}>
                    <div className="bar" style={{height: h + 'px', background: below ? 'linear-gradient(180deg,#ef4444,#991b1b)' : 'linear-gradient(180deg,#6366f1,#4338ca)', position:'relative' }}>
                      <div style={{position:'absolute',top:-14,left:'50%',transform:'translateX(-50%)',fontSize:9,color:'var(--text)',fontWeight:600}}>{v}</div>
                      {i === chartGames.length-1 && (
                        <div className="bar-line" style={{top: Math.max(0,lineTop)+'px'}} />
                      )}
                    </div>
                    <div className="muted" style={{fontSize:9,marginTop:2}}>{fmtDate(g.date)}</div>
                  </div>
                );
              })}
            </div>
            <div className="muted">Amber line = selected threshold. Red bars = under line.</div>
            <table style={{marginTop:12}}>
              <thead>
                <tr><th>Date</th><th>Opp</th><th>HA</th><th>{STAT_LABEL[stat]}</th><th>Min</th></tr>
              </thead>
              <tbody>
                {logs.slice(0,15).map((g,i) => (
                  <tr key={i}>
                    <td>{fmtDate(g.date)}</td>
                    <td style={{display:'flex',alignItems:'center',gap:4}}><img src={'https://a.espncdn.com/i/teamlogos/' + (sport==='NBA'?'nba':'nfl') + '/500/' + (g.opponent||'').toLowerCase() + '.png'} alt='' style={{width:16,height:16,objectFit:'contain'}} onError={ev=>ev.target.style.display='none'} />{g.opponent}</td>
                    <td>{g.homeAway}</td>
                    <td>{statValueSafe(g, stat)}</td>
                    <td>{g.minutes ?? g.snaps}</td>
                  </tr>
                ))}
                {logs.length > 0 && (
                  <tr>
                    <td colSpan={3}><strong>Avg (L{Math.min(15,logs.length)})</strong></td>
                    <td><strong>{(logs.slice(0,15).reduce((a,g)=>a+statValueSafe(g,stat),0)/Math.min(15,logs.length)).toFixed(1)}</strong></td>
                    <td></td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <div className="panel">
            <h3>Opponent Ranking Splits</h3>
            <div className="row" style={{marginBottom:8}}>
              <label>Toggle</label>
              <select value={opponentToggle} onChange={e=>setOpponentToggle(e.target.value)}>
                <option value="player">Player offense vs defense ranks</option>
                <option value="team">Team offense/defense vs ranked opponents</option>
              </select>
              <label>Line</label>
              <select value={selectedLine ?? lines[0]} onChange={e=>{setSelectedLine(Number(e.target.value)); loadSplits(Number(e.target.value));}}>
                {lines.map(l => <option key={l} value={l}>{l}+</option>)}
              </select>
              <button onClick={() => loadSplits(selectedLine ?? lines[0])}>Load</button>
            </div>
            {splits && (
              <div>
                <div className="muted">Total teams ranked: {splits.totalTeams}</div>
                <table>
                  <thead><tr><th>Bucket</th><th>Games</th><th>Hit rate</th></tr></thead>
                  <tbody>
                    {['top10','middle','bottom10'].map(b => {
                      const r = splits.bucketRates[b];
                      return (
                        <tr key={b}>
                          <td>{b === 'top10' ? 'Top-10 defenses' : b === 'bottom10' ? 'Bottom-10 defenses' : 'Middle'}</td>
                          <td>{r ? r.games : 0}</td>
                          <td>{r && r.games ? <HitBadge pct={r.hits/r.games} /> : <span className="muted">n/a</span>} {r ? `(${r.hits}/${r.games})` : ''}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                <h4 style={{marginTop:12}}>Versus same opponent</h4>
                <div className="row">
                  <label>Opponent</label>
                  <input value={opponent} onChange={e=>setOpponent(e.target.value)} placeholder="e.g. BOS" />
                  <button onClick={() => loadSplits(selectedLine ?? lines[0])}>Update</button>
                </div>
                {splits.h2h && (
                  <div style={{marginTop:8}}>
                    <div>Opponent: <strong>{splits.h2h.opponent}</strong></div>
                    <div>Games: {splits.h2h.games} {splits.h2h.warn ? <span className="warn">⚠ fewer than 3 games — small sample</span> : ''}</div>
                    <div>Average: {splits.h2h.avg !== null ? splits.h2h.avg.toFixed(1) : 'n/a'}</div>
                    {splits.h2h.hitRate !== null && <div>Hit rate: <HitBadge pct={splits.h2h.hitRate} /> ({splits.h2h.hits}/{splits.h2h.games})</div>}
                    {splits.h2h.gameLog && splits.h2h.gameLog.length > 0 && (
                      <table style={{marginTop:8}}>
                        <thead><tr><th>Date</th><th>{STAT_LABEL[stat]}</th><th>Min</th><th>HA</th></tr></thead>
                        <tbody>
                          {splits.h2h.gameLog.map((g,i) => (
                            <tr key={i}><td>{fmtDate(g.date)}</td><td>{g.value}</td><td>{g.minutes}</td><td>{g.homeAway}</td></tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="panel">
            <h3>Prediction — {STAT_LABEL[stat]} {selectedLine ?? lines[0]}+</h3>
            <div className="row" style={{marginBottom:8}}>
              <label>Line</label>
              <input type="number" value={selectedLine ?? lines[0]} onChange={e=>setSelectedLine(Number(e.target.value))} style={{width:70}} />
              <label>Home/Away</label>
              <select value={homeAway} onChange={e=>setHomeAway(e.target.value)}>
                <option value="home">Home</option>
                <option value="away">Away</option>
              </select>
              <label>Opponent</label>
              <input value={opponent} onChange={e=>setOpponent(e.target.value)} placeholder="team abbr" />
              <label>Book over odds</label>
              <input value={odds} onChange={e=>setOdds(e.target.value)} placeholder="-110" style={{width:80}} />
              <button onClick={() => loadPred(selectedLine ?? lines[0])}>Predict</button>
            </div>
            {pred && (
              <div>
                <div className="grid">
                  <div className="card">
                    <div className="muted">Projected {STAT_LABEL[stat]}</div>
                    <div style={{fontSize:24,fontWeight:700}}>{pred.prediction.projected}</div>
                  </div>
                  <div className="card">
                    <div className="muted">Est. over probability {pred.prediction.probability >= 0.6 ? '👍' : pred.prediction.probability <= 0.4 ? '👎' : '😐'}</div>
                    <div style={{fontSize:24,fontWeight:700}}>{(pred.prediction.probability*100).toFixed(1)}%</div>
                    <div style={{marginTop:6,height:10,background:'#e5e7eb',borderRadius:5,overflow:'hidden'}}>
                      <div style={{height:'100%',width:(pred.prediction.probability*100)+'%',background: pred.prediction.probability>=0.6 ? 'linear-gradient(90deg,#22c55e,#16a34a)' : pred.prediction.probability>=0.4 ? 'linear-gradient(90deg,#eab308,#ca8a04)' : 'linear-gradient(90deg,#ef4444,#dc2626)',borderRadius:5,transition:'width 0.3s'}} />
                    </div>
                    <div className="muted" style={{fontSize:10,marginTop:2}}>👍 60%+ likely over · 😐 40–60% toss-up · 👎 under 40% likely under.</div>
                    <div className="muted" style={{fontSize:10,marginTop:2}}>This is the model's estimated chance the player clears the line. It only matters relative to the book's price — check the Edge below: positive edge means the model likes the over more than the odds imply.</div>
                  </div>
                  <div className="card">
                    <div className="muted">Std dev (how much the stats bounce around)</div>
                    <div style={{fontSize:24,fontWeight:700}}>{pred.prediction.sd}</div>
                    <div style={{marginTop:4,height:6,background:'#e5e7eb',borderRadius:3,overflow:'hidden'}}><div style={{height:'100%',width:Math.min(100,pred.prediction.sd*3)+'%',background: pred.prediction.sd<5?'linear-gradient(90deg,#22c55e,#16a34a)':pred.prediction.sd<10?'linear-gradient(90deg,#eab308,#ca8a04)':'linear-gradient(90deg,#ef4444,#dc2626)',borderRadius:3,transition:'width 0.3s'}} /></div>
                    <div className="muted" style={{fontSize:10,marginTop:2}}>Think of it like a ruler. If a player scores 20, 22, 19, 21 — low std dev (steady). If they score 5, 40, 10, 35 — high std dev (all over the place). Lower is better for betting because you can trust the prediction more.</div>
                  </div>
                </div>
                {pred.value && (
                  <div style={{marginTop:8}}>
                    <span className={pred.value.positive ? 'value-pos' : 'value-neg'}>
                      Edge: {(pred.value.edge*100).toFixed(1)}% {pred.value.positive ? '(VALUE)' : ''}
                    </span>
                    <span className="muted"> — implied {(pred.value.impliedProb*100).toFixed(1)}%</span>
                    <div className="muted" style={{marginTop:4,fontSize:12}}>
                      Edge = model probability − implied probability from book odds. Positive edge means the model thinks the over is more likely than the book's price implies.
                    </div>
                  </div>
                )}
                {pred.prediction.advanced && (
                  <div className="panel" style={{marginTop:8,background:'var(--panel2)'}}>
                    <h4 style={{margin:'0 0 6px'}}>Next-Gen style metrics</h4>
                    <div className="grid">
                      {sport === 'NBA' ? (
                        <div className="card"><div className="muted">Per-36 {STAT_LABEL[stat]}</div><div style={{fontSize:18,fontWeight:700}}>{pred.prediction.advanced.per36.stat ?? 'n/a'}</div></div>
                      ) : (
                        <div className="card"><div className="muted">Per 100 snaps {STAT_LABEL[stat]}</div><div style={{fontSize:18,fontWeight:700}}>{pred.prediction.advanced.perSnap ?? 'n/a'}</div></div>
                      )}
                      <div className="card"><div className="muted">{sport === 'NBA' ? 'Minutes' : 'Snaps'} / game</div><div style={{fontSize:18,fontWeight:700}}>{pred.prediction.advanced.minutesPerGame ?? 'n/a'}</div></div>
                      <div className="card"><div className="muted">Trend (L5 − L15)</div><div style={{fontSize:18,fontWeight:700}}>{pred.prediction.advanced.trendL5vsL15}</div><div style={{marginTop:4,height:6,background:'#e5e7eb',borderRadius:3,overflow:'hidden'}}><div style={{height:'100%',width:Math.min(100,Math.abs(pred.prediction.advanced.trendL5vsL15)*10+50)+'%',background: pred.prediction.advanced.trendL5vsL15>=0?'linear-gradient(90deg,#22c55e,#16a34a)':'linear-gradient(90deg,#3b82f6,#1d4ed8)',borderRadius:3,marginLeft: pred.prediction.advanced.trendL5vsL15>=0?'50%':'0',transition:'width 0.3s'}} /></div><div className="muted" style={{fontSize:9,marginTop:2}}>Green=hotter lately, Blue=cooler lately</div></div>
                      <div className="card"><div className="muted">Consistency (CV)</div><div style={{fontSize:18,fontWeight:700}}>{pred.prediction.advanced.consistencyCV ?? 'n/a'}</div><div style={{marginTop:4,height:6,background:'#e5e7eb',borderRadius:3,overflow:'hidden'}}><div style={{height:'100%',width:Math.min(100,(pred.prediction.advanced.consistencyCV||0)*100)+'%',background: (pred.prediction.advanced.consistencyCV||0)<0.2?'linear-gradient(90deg,#22c55e,#16a34a)':(pred.prediction.advanced.consistencyCV||0)<0.4?'linear-gradient(90deg,#eab308,#ca8a04)':'linear-gradient(90deg,#ef4444,#dc2626)',borderRadius:3,transition:'width 0.3s'}} /></div><div className="muted" style={{fontSize:9,marginTop:2}}>Green=steady, Red=volatile</div></div>
                    </div>
                    <div className="muted" style={{marginTop:6,fontSize:12}}>
                      Per-36 = if the player played 36 minutes, how many stats would they get (fair comparison). Trend = are they doing better lately than their usual? CV = consistency — lower number = more steady, higher = more up-and-down. Snaps/game = how much playing time they get.
                    </div>
                  </div>
                )}
                <div className="warn" style={{marginTop:8}}>Estimated, not guaranteed</div>
                <button style={{marginTop:8}} onClick={()=>setShowCalc(!showCalc)}>{showCalc?'Hide':'How this is calculated'}</button>
                {showCalc && (
                  <div className="panel" style={{marginTop:8,background:'var(--panel2)'}}>
                    <pre style={{whiteSpace:'pre-wrap',fontSize:12}}>{JSON.stringify(pred.prediction, null, 2)}</pre>
                    <div className="muted">
                      Model: weighted recent form (L5 50%, L10 30%, L15 20%), season average, head-to-head, opponent defense rank, home/away, minutes/snaps trend. Probability via normal distribution around projection.
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}

function posBucketClient(pos, sport) {
  const p = String(pos || '').toUpperCase().replace(/[^A-Z]/g, '');
  if (!p) return null;
  if (sport === 'NFL') {
    if (p.includes('QB')) return 'QB';
    if (p.includes('RB') || p === 'FB') return 'RB';
    if (p.includes('WR')) return 'WR';
    if (p.includes('TE')) return 'TE';
    return null;
  }
  if (p.includes('PG')) return 'PG';
  if (p.includes('SG')) return 'SG';
  if (p.includes('SF')) return 'SF';
  if (p.includes('PF')) return 'PF';
  if (p === 'C' || p.includes('FC') || p.includes('CF')) return 'C';
  if (p === 'G') return 'G';
  if (p === 'F') return 'F';
  return null;
}

function statValueSafe(g, stat) {
  if (stat === 'rushRecYards') return (Number(g.rushYards)||0) + (Number(g.recYards)||0);
  if (stat === 'passRushYards') return (Number(g.passYards)||0) + (Number(g.rushYards)||0);
  if (stat === 'anytimeTD') return ((g.passTD||0)+(g.rushTD||0)+(g.recTD||0)) >= 1 ? 1 : 0;
  const map = { points:'points', rebounds:'rebounds', assists:'assists', pra:'pra', passYards:'passYards', rushYards:'rushYards', recYards:'recYards' };
  const key = map[stat] || stat;
  if (g[key] !== undefined && g[key] !== null) return Number(g[key]);
  const snake = String(stat).replace(/([A-Z])/g,'_$1').toLowerCase();
  if (g[snake] !== undefined && g[snake] !== null) return Number(g[snake]);
  return 0;
}

function BoardPage({ sport: sportProp, initialTeam, initialGame, initialDate }) {
  const [sport, setSport] = useState(sportProp || 'NBA');
  useEffect(() => { setSport(sportProp || 'NBA'); }, [sportProp]);
  const [stat, setStat] = useState('');
  const [teamFilter, setTeamFilter] = useState(initialTeam || '');
  const [gameFilter, setGameFilter] = useState(initialGame || '');
  const [playerFilter, setPlayerFilter] = useState('');
  const [limit, setLimit] = useState(20);
  const [minHitRate, setMinHitRate] = useState(0);
  const [window, setWindow] = useState(10);
  const [sort, setSort] = useState('hitRate');
  const [date, setDate] = useState(initialDate || new Date().toLocaleDateString('en-CA'));
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState(null);
  const [weeklyPra, setWeeklyPra] = useState(null);
  const [trending, setTrending] = useState([]);
  useEffect(() => { api.recommendedPra('NBA', 'week', 15).then(setWeeklyPra).catch(()=>{}); }, []);
  const [dailyPra, setDailyPra] = useState(null);
  const [nflPra, setNflPra] = useState(null);
  const [parlay, setParlay] = useState(null);
  const [games, setGames] = useState(null);

  const load = async () => {
    setLoading(true); setErr(null);
    try {
      const d = await api.board({ sport, stat: stat || undefined, minHitRate, window, sort, date });
      setData(d);
    } catch (e) { setErr(String(e.message || e)); }
    finally { setLoading(false); }
  };

  useEffect(() => { load(); }, [date, sport, stat, minHitRate, window, sort]);
  useEffect(() => {
    api.recommendedPra('NBA', 'week', 15).then(setWeeklyPra).catch(()=>{});
    api.recommendedNfl(10).then(setNflPra).catch(()=>{});
    const stats = sport === 'NBA' ? ['points','pra'] : ['passYards','rushYards','recYards','rushRecYards'];
    Promise.all(stats.map(st => api.trending(sport, st, 15).then(d => ({...d, stat: st})))).then(setTrending).catch(()=>{});
  }, [sport, stat]);

  return (
    <div>
      <div className="panel">
        <div className="row">

          <span className="muted" style={{fontWeight:700}}>{sport}</span>
          <label>Stat</label>
          <select value={stat} onChange={e=>setStat(e.target.value)}>
            <option value="">Any</option>
            {[...NBA_STATS,...NFL_STATS].map(s => <option key={s} value={s}>{STAT_LABEL[s]}</option>)}
          </select>

          <label>Window</label>
          <select value={window} onChange={e=>setWindow(Number(e.target.value))}>
            <option value={15}>L15</option>
            <option value={10}>L10</option>
            <option value={5}>L5</option>
          </select>
          <label>Sort</label>
          <select value={sort} onChange={e=>setSort(e.target.value)}>
            <option value="hitRate">Hit rate</option>
            <option value="edge">Edge</option>
          </select>
          {data && data.entries && (() => {
            const seen = new Map();
            for (const e of data.entries) if (e.matchup && e.matchupLabel && !seen.has(e.matchup)) seen.set(e.matchup, e.matchupLabel);
            const opts = [...seen.entries()].sort((a,b)=>a[1].localeCompare(b[1]));
            return opts.length ? (
              <>
                <label>Matchup</label>
                <select value={gameFilter} onChange={e=>setGameFilter(e.target.value)}>
                  <option value="">All matchups</option>
                  {opts.map(([k,l]) => <option key={k} value={k}>{l}</option>)}
                </select>
              </>
            ) : null;
          })()}
          <button onClick={load}>{loading?'Loading...':'Refresh'}</button>
          <button onClick={() => api.parlay(sport==='ALL'?'NBA':sport, 6).then(setParlay).catch(()=>{})}>6-Leg Parlay</button>

        </div>
      </div>
      {err && <div className="warn">Live data error: {err}</div>}
      {sport === 'NFL' && nflPra && nflPra.recommended && nflPra.recommended.length > 0 && (
        <div className="panel">
          <h3>NFL recommended props (pass/rush/rec)</h3>
          <div className="grid">
            {nflPra.recommended.map((rp,i) => (
              <div className="card" key={i}>
                <div style={{fontWeight:700}}>{rp.playerName} ({rp.team}) — {STAT_LABEL[rp.stat]} {rp.line}+{rp.opponent ? ` vs ${rp.opponent}` : ''}</div>
                <div className="muted">Avg {rp.avg} | Games {rp.hitRate.games} | Hit rate {(rp.hitRate.pct*100).toFixed(0)}%</div>
                <div style={{marginTop:6,fontSize:13}}>{rp.reason}</div>
                <div className="warn" style={{marginTop:4}}>Estimated, not guaranteed</div>
              </div>
            ))}
          </div>
        </div>
      )}
      {Array.isArray(trending) && trending.map((tr,ti) => (
        <div key={ti} className="panel">
          <h3>🔥 Who's Hot / ❄️ Who's Cool — {STAT_LABEL[tr.stat] || tr.stat}</h3>
          <div className="muted" style={{fontSize:12,marginBottom:6}}>L5 = average of last 5 games. L15 = average of last 15 games. If L5 is higher, the player is trending UP (hot). The number in parentheses is the difference.</div>
          <div className="grid">
            <div className="card">
              <div style={{fontWeight:700,color:'#22c55e'}}>🔥 Hot</div>
              {(tr.hot||[]).map((t,i) => (
                <div key={i} style={{fontSize:13,marginTop:4}}>{t.playerName} ({t.team}) — L5: {t.avg5} vs L15: {t.avg15} (<span style={{color:'#22c55e',fontWeight:700}}>{t.delta > 0 ? '+' : ''}{t.delta}</span>)</div>
              ))}
            </div>
            <div className="card">
              <div style={{fontWeight:700,color:'#60a5fa'}}>❄️ Cool</div>
              {(tr.cool||[]).map((t,i) => (
                <div key={i} style={{fontSize:13,marginTop:4}}>{t.playerName} ({t.team}) — L5: {t.avg5} vs L15: {t.avg15} (<span style={{color:'#ef4444',fontWeight:700}}>{t.delta > 0 ? '+' : ''}{t.delta}</span>)</div>
              ))}
            </div>
          </div>
        </div>
      ))}
      {parlay && parlay.legs && (
        <div className="panel">
          <h3>6-Leg Value Parlay ({parlay.sport})</h3>
          <div className="muted">Combined est. probability: {(parlay.combinedProb*100).toFixed(2)}% | Combined decimal odds: {parlay.combinedDecimalOdds}</div>
          <div className="muted" style={{fontSize:11,marginTop:4}}>
            💡 Combined probability = multiply each leg's win chance together (e.g., 91% x 91% x 90%...). Combined odds = multiply each leg's decimal odds. If you bet $1, you'd win about ${parlay.combinedDecimalOdds} if all legs hit. The probability is low because ALL legs must win.
          </div>
          <table>
            <thead><tr><th>Player</th><th>Stat</th><th>Line</th><th>Odds</th><th>Edge</th></tr></thead>
            <tbody>
              {parlay.legs.map((l,i) => (
                <tr key={i}>
                  <td>{l.playerName}</td>
                  <td>{STAT_LABEL[l.stat]}</td>
                  <td>{l.line}+</td>
                  <td>{l.overOdds}</td>
                  <td className={l.edge>0?'value-pos':'value-neg'}>{l.edge !== null ? (l.edge*100).toFixed(1)+'%' : '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="warn" style={{marginTop:8}}>Estimated, not guaranteed</div>
        </div>
      )}
      <div className="panel" style={{fontSize:12}}>
        <h3>💡 How EV &amp; Edge work (5th-grade version)</h3>
        <div><strong>Edge</strong> = Our chance the bet wins − The sportsbook's chance. If we think a player scores 25+ points 80% of the time, but the sportsbook's odds only imply 50%, the edge is 80% − 50% = +30%. That's a good bet.</div>
        <div style={{marginTop:4}}><strong>EV (Expected Value)</strong> = If you bet $100 over and over on this same bet, how much money would you make on average? Positive EV = you'd make money long-term. Negative EV = you'd lose money. It's just (chance to win × money you win) − (chance to lose × money you lose).</div>
        <div style={{marginTop:4}}><strong>Book</strong> = which sportsbook the odds/line came from (MockBook = demo data).</div>
        <div className="warn" style={{marginTop:4}}>Estimated, not guaranteed — these are model guesses, not certainties.</div>
      </div>
      {data && data.entries && data.entries.filter(e=>e.ev>0).length > 0 && (
        <div className="panel">
          <h3>💰 +EV Bets (positive expected value)</h3>
          <div className="grid">
            {data.entries.filter(e=>e.ev>0).slice(0,6).map((e,i) => (
              <div className="card" key={i}>
                <div style={{fontWeight:700}}>{e.playerName} — {STAT_LABEL[e.stat]} {e.line}+</div>
                <div className="muted">Odds {e.overOdds} | EV ${e.ev.toFixed(2)} per $100 | Edge {(e.edge*100).toFixed(1)}%</div>
                <div className="muted">Our guess: {(e.prediction.probability*100).toFixed(0)}% chance to win | Sportsbook thinks: {(e.impliedProb*100).toFixed(0)}%</div>
                <div className="muted" style={{fontSize:11,marginTop:4}}>💡 EV = how much money you'd make on average if you bet $100 over and over. Positive = good deal. Edge = our chance minus the sportsbook's chance.</div>
                <div className="warn" style={{marginTop:4}}>Estimated, not guaranteed</div>
              </div>
            ))}
          </div>
        </div>
      )}
      {games && games.games && games.games.length > 0 && (
        <div className="panel">
          <h3>📅 Upcoming Games ({games.sport}) — {games.date}</h3>
          <div className="grid">
            {games.games.map((g,i) => (
              <div className="card" key={i}>
                <div style={{fontWeight:700}}>{g.awayTeam} @ {g.homeTeam}</div>
                <div className="muted">{g.status || 'Scheduled'}</div>
              </div>
            ))}
          </div>
        </div>
      )}
      <div style={{display:'flex',gap:8,marginBottom:8,overflow:'hidden',borderRadius:8}}>
        {['NFLNBAComic1.jpg','NbaComic1.webp','NbaComic5.jpg'].map((img,i) => (
          <img key={i} src={'/' + img} alt='' style={{height:60,objectFit:'cover',borderRadius:8,flex:1}} />
        ))}
      </div>
      {data && (
        <div className="panel">
          <div className="muted">{data.count} props</div>
          {(() => {
            const bySport = {};
            let filteredEntries = teamFilter ? data.entries.filter(e => e.team === teamFilter) : data.entries;
            if (gameFilter) filteredEntries = filteredEntries.filter(e => e.matchup === gameFilter);
            if (playerFilter) filteredEntries = filteredEntries.filter(e => e.playerName === playerFilter);
            if (limit < 9999) filteredEntries = filteredEntries.slice(0, limit);
            for (const e of filteredEntries) {
              if (!bySport[e.sport]) bySport[e.sport] = {};
              const team = e.team || 'Unknown';
              if (!bySport[e.sport][team]) bySport[e.sport][team] = [];
              bySport[e.sport][team].push(e);
            }
            return (
              <table>
                <thead>
                  <tr>
                    <th>Sport</th><th>Player</th><th>Stat</th><th>Line</th><th>Odds</th><th>Opp</th>
                    <th>Hit rate</th><th>Proj</th><th>Prob</th><th>Edge</th><th>EV ($100)</th><th>Book</th>
                  </tr>
                </thead>
                <tbody>
                  {Object.keys(bySport).sort().map(sp => (
                    <React.Fragment key={sp}>
                      <tr style={{background:'#1e3a5f'}}>
                        <td colSpan={11} style={{fontWeight:700,color:'#93c5fd'}}>{sp}</td>
                      </tr>
                      {Object.keys(bySport[sp]).sort().map(team => (
                        <React.Fragment key={sp+'-'+team}>
                          <tr style={{background:'var(--panel2)'}}>
                            <td colSpan={11} style={{fontWeight:700}}>{team}</td>
                          </tr>
                          {bySport[sp][team].map((e,i) => (
                            <tr key={sp+'-'+team+'-'+i}>
                              <td>{e.sport}</td>
                              <td style={{display:'flex',alignItems:'center',gap:6}}>{e.headshot && <img src={e.headshot} alt='' style={{width:24,height:24,borderRadius:'50%',objectFit:'cover'}} onError={ev=>ev.target.style.display='none'} />}{e.playerName}</td>
                              <td>{STAT_LABEL[e.stat]}</td>
                              <td>{e.line}+</td>
                              <td>{e.overOdds}</td>
                              <td style={{fontSize:11}}>{e.opponent || '-'}</td>
                              <td><HitBadge pct={e.hitRate.pct} /> ({e.hitRate.hits}/{e.hitRate.games})</td>
                              <td>{e.prediction.projected}</td>
                              <td>{(e.prediction.probability*100).toFixed(1)}%</td>
                              <td className={e.edge>0?'value-pos':'value-neg'}>{e.edge !== null ? (e.edge*100).toFixed(1)+'%' : '-'}</td>
                              <td className={e.ev>0?'value-pos':'value-neg'}>{e.ev != null ? '$'+e.ev.toFixed(2) : '-'}</td>
                            </tr>
                          ))}
                        </React.Fragment>
                      ))}
                    </React.Fragment>
                  ))}
                </tbody>
              </table>
            )
          })()}
          <div className="warn" style={{marginTop:8}}>Estimated, not guaranteed</div>
        </div>
      )}
      {sport === 'NBA' && weeklyPra && weeklyPra.recommended && weeklyPra.recommended.length > 0 && (
        <div className="panel">
          <h3>Weekly PRA watchlist (top by season PRA)</h3>
          <div className="grid">
            {weeklyPra.recommended.map((rp,i) => (
              <div className="card" key={i}>
                <div style={{fontWeight:700}}>{rp.playerName} ({rp.team}) — PRA {rp.line}+{rp.opponent ? ` vs ${rp.opponent}` : ''}{rp.homeAway ? ` (${rp.homeAway})` : ''}</div>
                <div className="muted">Avg PRA {rp.avgPra} in {rp.avgMinutes} MPG | Hit rate {(rp.hitRate.pct*100).toFixed(0)}%</div>
                <div style={{marginTop:6,fontSize:13}}>{rp.reason}</div>
                {rp.injury && <div className="warn">Injury: {rp.injury.status}</div>}
                <div className="warn" style={{marginTop:4}}>Estimated, not guaranteed</div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function TeamsPage({ sport: sportProp }) {
  const [sport, setSport] = useState(sportProp || 'NBA');
  useEffect(() => { setSport(sportProp || 'NBA'); }, [sportProp]);
  const [teams, setTeams] = useState([]);
  const [team, setTeam] = useState('');
  const [stat, setStat] = useState('pra');
  const [minMinutes, setMinMinutes] = useState(15);
  const [data, setData] = useState(null);
  const [next, setNext] = useState(null);
  const [teamRank, setTeamRank] = useState(null);
  const [allRanks, setAllRanks] = useState(null);
  const stats = sport === 'NBA' ? NBA_STATS : NFL_STATS;

  useEffect(() => {
    setStat(sport === 'NBA' ? 'pra' : 'passRushYards');
    setMinMinutes(sport === 'NBA' ? 15 : 10);
    api.teams(sport).then(d => { setTeams(d.teams); if (d.teams.length) setTeam(d.teams[0].id); }).catch(()=>{});
    api.ranks(sport, sport==='NBA'?'points':'passRushYards', sport==='NBA'?15:10).then(d => setAllRanks(d)).catch(()=>{});
  }, [sport]);

  useEffect(() => {
    if (!team) return;
    api.roster(sport, team, stat, minMinutes, 6).then(setData).catch(()=>{});
    api.nextGame(sport, team, todayET()).then(setNext).catch(()=>{});
  }, [sport, team, stat, minMinutes]);
  useEffect(() => {
    if (!allRanks || !team) return;
    const r = allRanks.teams.find(t => t.team === team);
    setTeamRank(r || null);
  }, [allRanks, team]);

  return (
    <div>
      <div className="panel">
        <div className="row">
          <label>Sport</label>
          <select value={sport} onChange={e=>setSport(e.target.value)}>
            <option value="NBA">NBA</option>
            <option value="NFL">NFL</option>
          </select>
          <label>Team</label>
          <select value={team} onChange={e=>setTeam(e.target.value)}>
            {teams.map(t => <option key={t.id} value={t.id}>{t.name} ({t.id})</option>)}
          </select>
          <label>Stat</label>
          <select value={stat} onChange={e=>setStat(e.target.value)}>
            {stats.map(s => <option key={s} value={s}>{STAT_LABEL[s]}</option>)}
          </select>
          <label>Min {sport==='NBA'?'minutes':'snaps'}</label>
          <input type="number" value={minMinutes} onChange={e=>setMinMinutes(Number(e.target.value))} style={{width:60}} />
        </div>
      </div>
      {(next || teamRank) && (
        <div className="panel">
          <div className="row">
            {next && next.game && (
              <div className="card">
                <div className="muted">Next game</div>
                <div style={{fontWeight:700}}>{next.homeAway === 'home' ? 'vs' : '@'} {next.opponent}</div>
              </div>
            )}
            {teamRank && (
              <>
                <div className="card"><div className="muted">Offensive rank</div><div style={{fontWeight:700}}>#{teamRank.offensiveRank}{sport==='NBA' ? ` (${teamRank.offAvg})` : ` (${teamRank.pointsFor} PF)`}</div></div>
                <div className="card"><div className="muted">Defensive rank</div><div style={{fontWeight:700}}>#{teamRank.defensiveRank}{sport==='NBA' ? ` (${teamRank.defAvgAllowed} allowed)` : ` (${teamRank.pointsAgainst} PA)`}</div></div>
              </>
            )}
          </div>
        </div>
      )}
      {data && (
        <div className="panel">
          <h3>Top players by minutes — {data.team} ({STAT_LABEL[data.stat]})</h3>
          {sport === 'NFL' && teamRank && (
            <div className="row" style={{marginBottom:8}}>
              <div className="card"><div className="muted">Record</div><div style={{fontWeight:700}}>{teamRank.wins}-{teamRank.losses}</div></div>
              <div className="card"><div className="muted">Points For</div><div style={{fontWeight:700}}>{teamRank.pointsFor}</div></div>
              <div className="card"><div className="muted">Points Against</div><div style={{fontWeight:700}}>{teamRank.pointsAgainst}</div></div>
            </div>
          )}
          {sport === 'NBA' ? (
          <table>
            <thead>
              <tr><th>#</th><th>Player</th><th>Pos</th><th>Opp</th><th>Games</th><th>MPG</th><th>PPG</th><th>RPG</th><th>APG</th><th>PRA</th><th>Injury</th></tr>
            </thead>
            <tbody>
              {data.players.map((p,i) => (
                <tr key={p.playerId} style={i < 6 ? {} : {opacity:0.6}}>
                  <td>{i+1}{i < 6 ? ' ⭐' : ''}</td>
                  <td>{p.name}</td>
                  <td>{p.position}</td>
                  <td style={{fontWeight:600}}>{next && next.opponent ? ((next.homeAway === 'away' ? '@ ' : 'vs ') + next.opponent) : '—'}</td>
                  <td>{p.games}</td>
                  <td>{p.avgMinutes}</td>
                  <td>{p.avgPoints}</td>
                  <td>{p.avgRebounds}</td>
                  <td>{p.avgAssists}</td>
                  <td>{p.avgPra}</td>
                  <td>{p.injury ? <span className="warn">{p.injury.status}</span> : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
          ) : (
          <table>
            <thead>
              <tr><th>#</th><th>Player</th><th>Pos</th><th>Opp</th><th>Games</th><th>Snaps</th><th>PassYds</th><th>RushYds</th><th>RecYds</th><th>Rush+Rec</th><th>Pass+Rush</th><th>QBR</th><th>Injury</th></tr>
            </thead>
            <tbody>
              {data.players.map((p,i) => (
                <tr key={p.playerId} style={i < 6 ? {} : {opacity:0.6}}>
                  <td>{i+1}{i < 6 ? ' ⭐' : ''}</td>
                  <td>{p.name}</td>
                  <td>{p.position}</td>
                  <td style={{fontWeight:600}}>{next && next.opponent ? ((next.homeAway === 'away' ? '@ ' : 'vs ') + next.opponent) : '—'}</td>
                  <td>{p.games}</td>
                  <td>{p.avgSnaps}</td>
                  <td>{p.avgPassYards}</td>
                  <td>{p.avgRushYards}</td>
                  <td>{p.avgRecYards}</td>
                  <td>{((p.avgRushYards||0) + (p.avgRecYards||0)).toFixed(1)}</td>
                  <td>{p.avgPassRushYards}</td>
                  <td>{p.avgQbr !== null && p.avgQbr !== undefined ? p.avgQbr : '-'}</td>
                  <td>{p.injury ? <span className="warn">{p.injury.status}</span> : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
          )}
          <div className="muted" style={{marginTop:8}}>Top 6 by average minutes highlighted. Low-minute games excluded.</div>
        </div>
      )}
    </div>
  );
}

function NotesPage() {
  const [notes, setNotes] = useState([]);
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [loading, setLoading] = useState(false);
  const load = async () => {
    setLoading(true);
    try {
      const r = await fetch('/api/notes');
      const d = await r.json();
      setNotes(d.notes || []);
    } catch {}
    finally { setLoading(false); }
  };
  useEffect(() => { load(); }, []);
  const create = async () => {
    if (!title.trim()) return;
    await fetch('/api/notes', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title, content }) });
    setTitle(''); setContent('');
    load();
  };
  return (
    <div className="panel">
      <h3>📝 Notes (kashi.io)</h3>
      <div className="row" style={{marginBottom:8}}>
        <input placeholder="Title" value={title} onChange={e=>setTitle(e.target.value)} />
        <input placeholder="Content" value={content} onChange={e=>setContent(e.target.value)} style={{flex:1}} />
        <button onClick={create}>Add</button>
        <button onClick={load}>{loading?'Loading...':'Refresh'}</button>
      </div>
      <div className="grid">
        {notes.map((n,i) => (
          <div className="card" key={i}>
            <div style={{fontWeight:700}}>{n.title}</div>
            <div className="muted" style={{fontSize:12}}>{n.content}</div>
          </div>
        ))}
      </div>
    </div>
  );
}


function KalshiPage() {
  const [sport, setSport] = useState('NBA');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const load = async () => {
    setLoading(true);
    try {
      const r = await fetch('/api/kalshi?sport=' + sport);
      const d = await r.json();
      setData(d);
    } catch (e) { setData({ error: String(e) }); }
    finally { setLoading(false); }
  };
  useEffect(() => { load(); }, [sport]);
  return (
    <div className="panel">
      <h3>📈 Kalshi Prediction Markets</h3>
      <div className="row" style={{marginBottom:8}}>
        <label>Sport</label>
        <select value={sport} onChange={e=>setSport(e.target.value)}>
          <option value="NBA">NBA</option>
          <option value="NFL">NFL</option>
          <option value="ALL">All</option>
        </select>
        <button onClick={load}>{loading?'Loading...':'Refresh'}</button>
      </div>
      {data && data.markets && (
        <table>
          <thead><tr><th>Sport</th><th>Market</th><th>Yes Bid</th><th>Yes Ask</th><th>Last</th><th>Closes</th></tr></thead>
          <tbody>
            {data.markets.map((m,i) => (
              <tr key={i}>
                <td>{m.sport}</td>
                <td>{m.title}</td>
                <td>{m.yesBid}</td>
                <td>{m.yesAsk}</td>
                <td>{m.lastPrice}</td>
                <td style={{fontSize:11}}>{m.closeTime ? new Date(m.closeTime).toLocaleString() : '-'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {data && data.error && <div className="warn">{data.error}</div>}
      <div className="panel" style={{fontSize:12,marginTop:8}}>
        <h4>💡 How to read Kalshi</h4>
        <div><strong>Yes Bid/Ask/Last</strong> are prices from 0.00 to 1.00 (like 0 to 100%). They represent the market's guess of how likely the event is. 0.57 = 57% chance the team wins.</div>
        <div style={{marginTop:4}}><strong>Bid</strong> = price you can sell at (what buyers offer). <strong>Ask</strong> = price you can buy at (what sellers want). <strong>Last</strong> = last trade price.</div>
        <div style={{marginTop:4}}>Kalshi is a prediction market — people bet real money on yes/no outcomes. Higher price = more people think it will happen.</div>
        <div className="warn" style={{marginTop:4}}>Estimated, not guaranteed — market prices change constantly.</div>
      </div>
    </div>
  );
}


function DefensePosTable({ data }) {
  const posOrder = { NBA: ['PG','SG','SF','PF','C','G','F'], NFL: ['QB','RB','WR','TE'] };
  const order = posOrder[data.sport] || Object.keys(data.positions);
  const posKeys = order.filter(p => data.positions[p] && data.positions[p].length);
  if (!posKeys.length) return <div className="muted">No position data available yet.</div>;
  const teams = [...new Set(posKeys.flatMap(p => data.positions[p].map(t => t.team)))].sort();
  const lookup = {};
  for (const p of posKeys) for (const t of data.positions[p]) lookup[p + '|' + t.team] = t;
  const rankColor = (rank, total) => {
    const pct = rank / total;
    return pct <= 0.34 ? '#22c55e' : pct >= 0.67 ? '#ef4444' : 'var(--text)';
  };
  return (
    <div style={{overflowX:'auto'}}>
      <table>
        <thead><tr><th>Team</th>{posKeys.map(p => <th key={p}>{p}</th>)}</tr></thead>
        <tbody>
          {teams.map(team => (
            <tr key={team}>
              <td style={{fontWeight:600}}>{team}</td>
              {posKeys.map(p => {
                const e = lookup[p + '|' + team];
                if (!e) return <td key={p} className="muted">—</td>;
                return (
                  <td key={p} style={{color: rankColor(e.rank, data.positions[p].length)}} title={`${e.avgAllowed} ${STAT_LABEL[data.stat]?.toLowerCase() || data.stat} allowed · ${e.games} games`}>
                    #{e.rank} <span className="muted" style={{fontSize:10}}>{e.avgAllowed}</span>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <div className="muted" style={{fontSize:11,marginTop:6}}>
        # = defensive rank vs that position for {STAT_LABEL[data.stat] || data.stat} (1 = allows fewest = best defense). Number = avg allowed per game. Green = strong defense, red = weak defense (good matchup for overs).
      </div>
    </div>
  );
}

function CheatsheetPage({ sport }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [minGames, setMinGames] = useState(1);
  const [minHitRate, setMinHitRate] = useState(0);
  const [teamFilter, setTeamFilter] = useState('');
  const [statFilter, setStatFilter] = useState('');
  const [defData, setDefData] = useState(null);
  const [defStat, setDefStat] = useState(sport === 'NBA' ? 'points' : 'passRushYards');
  useEffect(() => { setDefStat(sport === 'NBA' ? 'points' : 'passRushYards'); }, [sport]);
  useEffect(() => {
    const minM = sport === 'NBA' ? 15 : 10;
    api.positionRanks(sport, defStat, minM).then(setDefData).catch(() => setDefData(null));
  }, [sport, defStat]);
  // default to a single team (user picks others via the dropdown) instead of showing all teams
  useEffect(() => {
    if (!teamFilter && data && data.entries && data.entries.length) {
      const ts = [...new Set(data.entries.map(e => e.team).filter(Boolean))].sort();
      if (ts.length) setTeamFilter(ts[0]);
    }
  }, [data]);
  const load = async () => {
    setLoading(true);
    try {
      const sp = sport === 'ALL' ? 'NBA' : sport;
      const today = new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
      const d = await (await fetch('/api/props?sport=' + sp + '&date=' + today + '&limit=300')).json();
      let filtered = (d.entries||[]).filter(e => e.hitRate && e.hitRate.games >= minGames && e.hitRate.pct >= minHitRate && e.book !== 'MockBook' && e.source !== 'mock (demo)');
      if (teamFilter) filtered = filtered.filter(e => e.team === teamFilter);
      if (statFilter) filtered = filtered.filter(e => e.stat === statFilter);
      const groups = {};
      for (const e of filtered) {
        const key = e.hitRate.hits + '/' + e.hitRate.games;
        if (!groups[key]) groups[key] = [];
        groups[key].push(e);
      }
      setData({ ...d, filtered, groups });
    } catch (e) { setData({ error: String(e) }); }
    finally { setLoading(false); }
  };
  useEffect(() => { load(); }, [sport, minGames, minHitRate, teamFilter, statFilter]);
  return (
    <div className="panel">
      <h3>📋 Cheatsheet — Props by hit rate</h3>
      <div className="muted" style={{fontSize:11,marginBottom:6}}>Props for every player with a game today. "Model" in Book = model line (no sportsbook odds yet); "—" odds = no real line available.</div>
      <div className="row" style={{marginBottom:8}}>
        <label>Min games</label>
        <input type="number" value={minGames} onChange={e=>setMinGames(Number(e.target.value))} style={{width:60}} />
        <label>Min hit rate</label>
        <select value={minHitRate} onChange={e=>setMinHitRate(Number(e.target.value))}>
          <option value={1}>100%</option>
          <option value={0.8}>80%+</option>
          <option value={0.6}>60%+</option>
          <option value={0.4}>40%+</option>
          <option value={0}>All</option>
        </select>
        <label>Team</label>
        <select value={teamFilter} onChange={e=>setTeamFilter(e.target.value)}>
          <option value="">All teams</option>
          {data && data.entries && [...new Set(data.entries.map(e=>e.team))].sort().map(t => <option key={t} value={t}>{t}</option>)}
        </select>
        <label>Stat</label>
        <select value={statFilter} onChange={e=>setStatFilter(e.target.value)}>
          <option value="">All stats</option>
          {data && data.entries && [...new Set(data.entries.map(e=>e.stat))].sort().map(st => <option key={st} value={st}>{STAT_LABEL[st]||st}</option>)}
        </select>
        <button onClick={load}>{loading?'Loading...':'Refresh'}</button>
      </div>
      {data && data.filtered && data.filtered.length === 0 && <div className="muted">No props match these filters.</div>}
      {data && data.groups && Object.keys(data.groups).sort((a,b) => {
        const [ah,ag] = a.split('/').map(Number);
        const [bh,bg] = b.split('/').map(Number);
        return (bh/bg) - (ah/ag);
      }).map(key => (
        <div key={key} className="panel" style={{marginBottom:8}}>
          <h4>🎯 {key} hit rate</h4>
          <table>
            <thead><tr><th>Player</th><th>Team</th><th>Opp</th><th>Stat</th><th>Line</th><th>Odds</th><th>Proj</th><th>Book</th></tr></thead>
            <tbody>
              {data.groups[key].map((e,i) => (
                <tr key={i}>
                  <td style={{fontWeight:700,display:'flex',alignItems:'center',gap:6}}>
                    {e.team && <img src={'https://a.espncdn.com/i/teamlogos/' + (e.sport==='NBA'?'nba':'nfl') + '/500/' + e.team.toLowerCase() + '.png'} alt='' style={{width:20,height:20,objectFit:'contain'}} onError={ev=>ev.target.style.display='none'} />}
                    {e.headshot && <img src={e.headshot} alt='' style={{width:24,height:24,borderRadius:'50%',objectFit:'cover'}} onError={ev=>ev.target.style.display='none'} />}
                    {e.playerName}
                  </td>
                  <td>{e.team}</td>
                  <td style={{fontWeight:600}}>{e.opponent ? ((e.homeAway === 'away' ? '@ ' : 'vs ') + e.opponent) : '—'}</td>
                  <td>{STAT_LABEL[e.stat]}</td>
                  <td>{e.line}+</td>
                  <td>{e.overOdds ?? '—'}</td>
                  <td>{e.prediction.projected}</td>
                  <td style={{fontSize:11}}>{e.book || 'Model'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ))}
      {defData && defData.positions && (
        <div className="panel" style={{marginTop:12}}>
          <h3>🛡️ Defense vs Position</h3>
          <div className="row" style={{marginBottom:8}}>
            <label>Stat</label>
            <select value={defStat} onChange={e=>setDefStat(e.target.value)}>
              {(sport === 'NBA' ? NBA_STATS : NFL_STATS).map(s => <option key={s} value={s}>{STAT_LABEL[s]}</option>)}
            </select>
          </div>
          <DefensePosTable data={defData} />
        </div>
      )}
      {data && data.error && <div className="warn">{data.error}</div>}
      <div className="warn" style={{marginTop:8}}>Estimated, not guaranteed.</div>
    </div>
  );
}


function EVPage() {
  const [nba, setNba] = useState(null);
  const [nfl, setNfl] = useState(null);
  const [loading, setLoading] = useState(false);
  const [teamFilter, setTeamFilter] = useState('');
  const [gameFilter, setGameFilter] = useState('');
  const [playerFilter, setPlayerFilter] = useState('');
  const [limit, setLimit] = useState(20);
  const load = async () => {
    setLoading(true);
    try {
      const [d1, d2] = await Promise.all([
        fetch('/api/board?sport=NBA&window=10&sort=edge').then(r=>r.json()),
        fetch('/api/board?sport=NFL&window=10&sort=edge').then(r=>r.json()),
      ]);
      setNba(d1); setNfl(d2);
    } catch (e) { setNba({error:String(e)}); }
    finally { setLoading(false); }
  };
  useEffect(() => { load(); }, []);
  const filterEntries = (d) => {
    if (!d || !d.entries) return [];
    let e = d.entries.filter(x => x.ev > 0);
    if (teamFilter) e = e.filter(x => x.team === teamFilter);
    if (playerFilter) e = e.filter(x => x.playerName === playerFilter);
    return e.sort((a,b) => b.ev - a.ev);
  };
  const allTeams = [...new Set([...(nba?.entries||[]),...(nfl?.entries||[])].map(e=>e.team))].sort();
  const allPlayers = [...new Set([...(nba?.entries||[]),...(nfl?.entries||[])].map(e=>e.playerName))].sort();
  const renderSport = (d, label) => {
    if (!d || !d.entries) return null;
    const evs = filterEntries(d);
    // group by team
    const byTeam = {};
    for (const e of evs) {
      const t = e.team || 'Unknown';
      if (!byTeam[t]) byTeam[t] = [];
      byTeam[t].push(e);
    }
    return (
      <div className="panel">
        <h3>💰 {label} — Positive EV Bets</h3>
        {evs.length === 0 && <div className="muted">No +EV bets found.</div>}
        {Object.keys(byTeam).sort().map(team => (
          <div key={team} style={{marginBottom:12}}>
            <div style={{fontWeight:700,background:'var(--panel2)',padding:'4px 8px',borderRadius:4}}>{team}</div>
            <table>
              <thead><tr><th>Player</th><th>Stat</th><th>Line</th><th>Odds</th><th>Hit rate</th><th>Prob</th><th>Edge</th><th>EV ($100)</th><th>Book</th></tr></thead>
              <tbody>
                {byTeam[team].map((e,i) => (
                  <tr key={i}>
                    <td style={{fontWeight:700,display:'flex',alignItems:'center',gap:6}}>{e.headshot && <img src={e.headshot} alt='' style={{width:24,height:24,borderRadius:'50%',objectFit:'cover'}} onError={ev=>ev.target.style.display='none'} />}{e.playerName}</td>
                    <td>{STAT_LABEL[e.stat]}</td>
                    <td>{e.line}+</td>
                    <td>{e.overOdds}</td>
                    <td><HitBadge pct={e.hitRate.pct} /> ({e.hitRate.hits}/{e.hitRate.games})</td>
                    <td>{(e.prediction.probability*100).toFixed(1)}%</td>
                    <td className={e.edge>0?'value-pos':'value-neg'}>{(e.edge*100).toFixed(1)}%</td>
                    <td className="value-pos">${e.ev.toFixed(2)}</td>
                    <td style={{fontSize:11}}>{e.book}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}
      </div>
    );
  };
  return (
    <div>
      <div className="panel" style={{fontSize:12}}>
        <h3>💡 EV = Expected Value</h3>
        <div>If you bet $100 on this prop over and over, EV tells you how much you'd make on average. Positive EV = good deal long-term. Edge = our win chance minus the sportsbook's win chance.</div>
        <div className="warn" style={{marginTop:4}}>Estimated, not guaranteed.</div>
      </div>
      <div className="row" style={{marginBottom:8}}>
        <label>Team</label>
        <select value={teamFilter} onChange={e=>setTeamFilter(e.target.value)}>
          <option value="">All teams</option>
          {allTeams.map(t => <option key={t} value={t}>{t}</option>)}
        </select>
        <label>Player</label>
        <select value={playerFilter} onChange={e=>setPlayerFilter(e.target.value)} style={{maxWidth:160}}>
          <option value="">All players</option>
          {allPlayers.map(p => <option key={p} value={p}>{p}</option>)}
        </select>
        <button onClick={load}>{loading?'Loading...':'Refresh'}</button>
      </div>
      {renderSport(nba, 'NBA')}
      {renderSport(nfl, 'NFL')}
    </div>
  );
}


function LearnPage() {
  const sections = [
    { title: 'What is +EV (Expected Value)?', body: 'EV measures whether a bet is profitable long-term. A bet is +EV when the sportsbook\'s odds are higher than the true probability. Formula: EV% = (Book Odds / Fair Odds - 1) x 100. Over thousands of bets, +EV bettors profit.' },
    { title: 'How to Remove the Vig', body: 'The vig (juice) is the sportsbook\'s margin. To find true probability: 1) Convert American odds to implied probability. 2) Sum all outcomes in the market. 3) Normalize each probability. 4) Convert back to odds. SharpAPI uses Pinnacle (sharpest book) as the reference.' },
    { title: 'What is Arbitrage?', body: 'Arbitrage is betting on all outcomes across different sportsbooks to guarantee profit. If Book A has Team X at +110 and Book B has Team Y at +105, you can bet both and lock in profit regardless of outcome.' },
    { title: 'Hit Rate', body: 'Hit rate = (number of games where player exceeded the line) / (total games). We show L5, L10, L15 windows. Always check sample size — fewer than 3 games is unreliable.' },
    { title: 'Implied Probability', body: 'American odds -110 = 52.4% implied probability. +150 = 40%. Formula: negative odds: (-odds)/(-odds+100). Positive odds: 100/(odds+100).' },
    { title: 'Expected Value (EV)', body: 'EV = (Probability of winning x Amount won) - (Probability of losing x Amount lost). Per $100 stake. Positive EV = profitable long-term. Our model uses L5/L10/L15 averages, opponent defense, home/away, and minutes trends.' },
    { title: 'Opponent Defense Ranks', body: 'Teams ranked by points allowed (NBA) or yards allowed (NFL). Top-10 defenses are hardest to score against. Bottom-10 are easiest. We split hit rates by opponent defense tier.' },
    { title: 'Head-to-Head (H2H)', body: 'How a player performs against a specific opponent. Small samples (under 3 games) are flagged with a warning.' },
    { title: 'Line Movement', body: 'Odds change as money comes in. SharpAPI tracks these changes. Our board uses the latest available lines.' },
    { title: 'Kalshi (Prediction Markets)', body: 'Kalshi is a regulated prediction market. Prices (0.00-1.00) represent market-implied probability. 0.57 = 57% chance. Bid = sell price, Ask = buy price.' },
  ];
  return (
    <div className="panel">
      <div style={{display:'flex',gap:8,marginBottom:8,overflow:'hidden',borderRadius:8}}>
        {['NbaComic3.jpg','NbaComic7.jpg','NbaComic11.jpg'].map((img,i) => (
          <img key={i} src={'/' + img} alt='' style={{height:60,objectFit:'cover',borderRadius:8,flex:1}} />
        ))}
      </div>
      <h3>📚 Learn — Sports Betting Data Concepts</h3>
      <div className="muted" style={{marginBottom:8}}>Educational content. Not betting advice.</div>
      {sections.map((s,i) => (
        <div key={i} className="card" style={{marginBottom:8}}>
          <div style={{fontWeight:700}}>{s.title}</div>
          <div className="muted" style={{fontSize:13,marginTop:4}}>{s.body}</div>
        </div>
      ))}
    </div>
  );
}


function GamesPage({ setSport, setBoardTeamFilter, setBoardGameFilter, setBoardDate, setView }) {
  const [selectedDate, setSelectedDate] = useState(new Date().toLocaleDateString('en-CA'));
  const [games, setGames] = useState({ nba: [], nfl: [] });
  const [loading, setLoading] = useState(false);
  const [viewMonth, setViewMonth] = useState(new Date());
  const loadDate = async (dt) => {
    setSelectedDate(dt);
    setLoading(true);
    try {
      const [dn, df] = await Promise.all([
        fetch('/api/games?sport=NBA&date=' + dt).then(r=>r.json()),
        fetch('/api/games?sport=NFL&date=' + dt).then(r=>r.json()),
      ]);
      setGames({ nba: dn.games||[], nfl: df.games||[] });
    } catch (e) { setGames({nba:[],nfl:[]}); }
    finally { setLoading(false); }
  };
  useEffect(() => { loadDate(selectedDate); }, []);
  // calendar grid
  const year = viewMonth.getFullYear();
  const month = viewMonth.getMonth();
  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month+1, 0).getDate();
  const cells = [];
  for (let i = 0; i < firstDay; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(d);
  const monthNames = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  const fmt = (d) => year + '-' + String(month+1).padStart(2,'0') + '-' + String(d).padStart(2,'0');
  const renderGames = (games, label) => (
    <div className="panel">
      <h3>{label === 'NBA' ? '🏀' : '🏈'} {label} Games — {fmtDate(selectedDate)}</h3>
      {(!games || games.length === 0) && <div className="muted">No games.</div>}
      {games && games.length > 0 && (
        <table>
          <thead><tr><th>Away</th><th></th><th>Home</th><th>Status</th><th></th></tr></thead>
          <tbody>
            {games.map((g,i) => (
              <tr key={i}>
                <td style={{fontWeight:700,display:'flex',alignItems:'center',gap:4}}>
                  <img src={'https://a.espncdn.com/i/teamlogos/' + (label==='NBA'?'nba':'nfl') + '/500/' + (g.awayTeam||'').toLowerCase() + '.png'} alt='' style={{width:20,height:20,objectFit:'contain'}} onError={ev=>ev.target.style.display='none'} />
                  {g.awayTeam}
                </td>
                <td>@</td>
                <td style={{fontWeight:700,display:'flex',alignItems:'center',gap:4}}>
                  <img src={'https://a.espncdn.com/i/teamlogos/' + (label==='NBA'?'nba':'nfl') + '/500/' + (g.homeTeam||'').toLowerCase() + '.png'} alt='' style={{width:20,height:20,objectFit:'contain'}} onError={ev=>ev.target.style.display='none'} />
                  {g.homeTeam}
                </td>
                <td className="muted">
                  {g.status || 'Scheduled'}
                  {g.homeScore != null && g.awayScore != null && String(g.status || '').toLowerCase() !== 'scheduled' && (
                    <span style={{fontWeight:700,color:'var(--text)',marginLeft:6}}>{g.awayScore}–{g.homeScore}</span>
                  )}
                </td>
                <td><button onClick={() => { setBoardTeamFilter(''); setBoardGameFilter([g.awayTeam, g.homeTeam].filter(Boolean).sort().join('|')); setBoardDate(g.date || selectedDate); setSport(label==='NBA'?'NBA':'NFL'); setView('board'); }} style={{fontSize:10,padding:'2px 6px'}}>View props</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
  return (
    <div>
      <div style={{display:'flex',gap:8,marginBottom:8,overflow:'hidden',borderRadius:8}}>
        {['NFLComic1.jpg','NbaComic2.webp','NbaComic6.jpg'].map((img,i) => (
          <img key={i} src={'/' + img} alt='' style={{height:60,objectFit:'cover',borderRadius:8,flex:1}} />
        ))}
      </div>
      <div className="panel">
        <h3>📅 Game Calendar</h3>
        <div className="row" style={{marginBottom:8}}>
          <button onClick={() => setViewMonth(new Date(viewMonth.getFullYear(), viewMonth.getMonth()-1, 1))}>◀</button>
          <span style={{fontWeight:700}}>{monthNames[month]} {year}</span>
          <button onClick={() => setViewMonth(new Date(viewMonth.getFullYear(), viewMonth.getMonth()+1, 1))}>▶</button>
        </div>
        <div style={{display:'grid',gridTemplateColumns:'repeat(7,1fr)',gap:4,textAlign:'center'}}>
          {['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].map(d => <div key={d} style={{fontWeight:700,fontSize:11}}>{d}</div>)}
          {cells.map((d,i) => d === null ? <div key={i}></div> : (
            <button key={i} onClick={() => loadDate(fmt(d))} style={{
              padding:6, borderRadius:6, border:'1px solid var(--border)',
              background: fmt(d) === selectedDate ? 'var(--blue)' : 'var(--panel2)',
              color: fmt(d) === selectedDate ? '#fff' : 'var(--text)', cursor:'pointer', fontSize:12
            }}>{d}</button>
          ))}
        </div>
        <div style={{marginTop:8}} className="muted">Selected: {fmtDate(selectedDate)}</div>
      </div>
      {loading && <div className="muted">Loading...</div>}
      {renderGames(games.nba, 'NBA')}
      {renderGames(games.nfl, 'NFL')}
    </div>
  );
}
