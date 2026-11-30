#!/usr/bin/env python3
"""NBA data microservice using nba_api (no API key). Run: pip3 install nba_api; python3 nba_service.py"""
import json, http.server, socketserver, urllib.parse, traceback

try:
    from nba_api.stats.static import teams as nba_teams
    from nba_api.stats.endpoints import commonteamroster, playergamelog, scoreboardv2
    NBA_OK = True
except Exception as e:
    NBA_OK = False
    IMPORT_ERROR = str(e)

PORT = 5001

def send(handler, obj, status=200):
    data = json.dumps(obj).encode()
    handler.send_response(status)
    handler.send_header('Content-Type', 'application/json')
    handler.send_header('Content-Length', str(len(data)))
    handler.send_header('Access-Control-Allow-Origin', '*')
    handler.end_headers()
    handler.wfile.write(data)

class Handler(http.server.BaseHTTPRequestHandler):
    def do_GET(self):
        parsed = urllib.parse.urlparse(self.path)
        qs = urllib.parse.parse_qs(parsed.query)
        path = parsed.path
        try:
            if not NBA_OK:
                send(self, {'error': 'nba_api not installed: ' + IMPORT_ERROR}, 500)
                return
            if path == '/teams':
                ts = nba_teams.get_teams()
                out = [{'id': t['id'], 'abbreviation': t['abbreviation'], 'full_name': t['full_name']} for t in ts]
                send(self, {'data': out})
            elif path == '/players':
                team_abbr = qs.get('team', [None])[0]
                if team_abbr:
                    # find team id
                    ts = nba_teams.get_teams()
                    tid = None
                    for t in ts:
                        if t['abbreviation'].upper() == team_abbr.upper():
                            tid = t['id']; break
                    if tid is None:
                        send(self, {'data': []}); return
                    roster = commonteamroster.CommonTeamRoster(team_id=tid).get_dict()['resultSets'][0]
                    headers = roster['headers']
                    rows = roster['rowSet']
                    out = []
                    for r in rows:
                        d = dict(zip(headers, r))
                        out.append({'id': d.get('PLAYER_ID'), 'name': d.get('PLAYER'), 'position': d.get('POSITION'), 'team': team_abbr.upper()})
                    send(self, {'data': out})
                else:
                    name = qs.get('name', [''])[0]
                    # search all players via static
                    from nba_api.stats.static import players as nba_players
                    ps = nba_players.get_players()
                    if name:
                        nl = name.lower()
                        ps = [p for p in ps if nl in p['full_name'].lower()]
                    out = [{'id': p['id'], 'name': p['full_name'], 'is_active': p.get('is_active', True)} for p in ps[:50]]
                    send(self, {'data': out})
            elif path == '/gamelog':
                pid = qs.get('player_id', [None])[0]
                season = qs.get('season', ['2025-26'])[0]
                if not pid:
                    send(self, {'error': 'player_id required'}, 400); return
                gl = playergamelog.PlayerGameLog(player_id=pid, season=season).get_dict()['resultSets'][0]
                headers = gl['headers']
                rows = gl['rowSet']
                out = []
                for r in rows:
                    d = dict(zip(headers, r))
                    matchup = d.get('MATCHUP', '')
                    home = ' vs. ' in matchup
                    opp = matchup.split(' vs. ')[-1] if home else matchup.split(' @ ')[-1]
                    mins = d.get('MIN', 0)
                    pts = d.get('PTS', 0) or 0
                    reb = d.get('REB', 0) or 0
                    ast = d.get('AST', 0) or 0
                    out.append({
                        'gameId': d.get('Game_ID'),
                        'date': d.get('GAME_DATE'),
                        'opponent': opp.strip(),
                        'homeAway': 'home' if home else 'away',
                        'minutes': mins,
                        'points': pts, 'rebounds': reb, 'assists': ast, 'pra': pts+reb+ast,
                        'dnp': (mins == 0 or mins is None),
                    })
                out.sort(key=lambda x: x['date'], reverse=True)
                send(self, {'data': out})
            elif path == '/schedule':
                date = qs.get('date', [None])[0]
                if not date:
                    send(self, {'error': 'date required'}, 400); return
                # scoreboardv2 needs date MM/DD/YYYY
                parts = date.split('-')
                dstr = f"{parts[1]}/{parts[2]}/{parts[0]}"
                sb = scoreboardv2.ScoreboardV2(game_date=dstr).get_dict()
                # GameHeader result set
                gh = None
                for rs in sb['resultSets']:
                    if rs['name'] == 'GameHeader':
                        gh = rs; break
                if not gh:
                    send(self, {'data': []}); return
                headers = gh['headers']
                rows = gh['rowSet']
                out = []
                for r in rows:
                    d = dict(zip(headers, r))
                    out.append({
                        'id': f"nba-py-{d.get('GAME_ID')}",
                        'sport': 'NBA',
                        'date': date,
                        'homeTeam': None,
                        'awayTeam': None,
                        'status': d.get('GAME_STATUS_TEXT'),
                    })
                send(self, {'data': out})
            else:
                send(self, {'error': 'not found'}, 404)
        except Exception as e:
            traceback.print_exc()
            send(self, {'error': str(e)}, 500)

    def log_message(self, *args):
        pass

with socketserver.TCPServer(('', PORT), Handler) as httpd:
    print(f'NBA service listening on http://localhost:{PORT}')
    httpd.serve_forever()
