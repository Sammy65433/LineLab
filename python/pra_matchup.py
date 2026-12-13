#!/usr/bin/env python3
"""
PRA Matchup Analyzer — LineLab helper

For a given player, pulls their real game log via nba_api and computes:
  - PRA (Points + Rebounds + Assists) per game
  - Average PRA vs EACH opponent
  - Over/Under hit rate for a prop line (e.g., "PRA over 40.5")

Run:  python3 pra_matchup.py "LeBron James" 40.5 2025-26
      python3 pra_matchup.py "Nikola Jokic" 50.5
"""

import sys
from collections import defaultdict

from nba_api.stats.static import players as nba_players
from nba_api.stats.endpoints import playergamelog


def find_player(name: str):
    """Search nba_api's static player list by name (partial match OK)."""
    name = name.lower()
    matches = [p for p in nba_players.get_players()
               if name in p["full_name"].lower() and p.get("is_active", True)]
    if not matches:
        # retry without the active filter
        matches = [p for p in nba_players.get_players()
                   if name in p["full_name"].lower()]
    if not matches:
        raise SystemExit(f"No player found matching '{name}'")
    # exact match first, else first result
    return next((p for p in matches if p["full_name"].lower() == name), matches[0])


def get_pra_games(player_id: int, season: str):
    """Return list of {date, opponent, pra} for games with minutes played."""
    gl = playergamelog.PlayerGameLog(player_id=player_id, season=season).get_dict()
    headers = gl["resultSets"][0]["headers"]
    rows = gl["resultSets"][0]["rowSet"]

    games = []
    for r in rows:
        d = dict(zip(headers, r))
        mins = d.get("MIN", 0) or 0
        if mins == 0:                      # DNP — skip
            continue
        pts = d.get("PTS", 0) or 0
        reb = d.get("REB", 0) or 0
        ast = d.get("AST", 0) or 0

        matchup = d.get("MATCHUP", "")
        opp = (matchup.split(" vs. ")[-1] if " vs. " in matchup
               else matchup.split(" @ ")[-1]).strip()

        games.append({
            "date": d.get("GAME_DATE"),
            "opponent": opp,
            "pra": pts + reb + ast,
            "pts": pts, "reb": reb, "ast": ast,
        })
    return games


def main():
    if len(sys.argv) < 2:
        print('Usage: python3 pra_matchup.py "Player Name" [line] [season]')
        print('Example: python3 pra_matchup.py "LeBron James" 40.5 2025-26')
        sys.exit(1)

    name = sys.argv[1]
    line = float(sys.argv[2]) if len(sys.argv) > 2 else None
    season = sys.argv[3] if len(sys.argv) > 3 else "2026-27"

    player = find_player(name)
    games = get_pra_games(player["id"], season)

    if not games:
        raise SystemExit(f"No games found for {player['full_name']} in {season}")

    # --- Overall PRA stats ---
    pras = [g["pra"] for g in games]
    avg = sum(pras) / len(pras)

    print(f"\n{player['full_name']} — {season}")
    print(f"Games played: {len(games)}")
    print(f"Avg PRA:      {avg:.1f}   (min {min(pras)}, max {max(pras)})")

    if line is not None:
        overs = sum(1 for p in pras if p > line)
        unders = len(pras) - overs
        pct = 100 * overs / len(pras)
        print(f"PRA {line} line:  {overs} overs / {unders} unders  "
              f"({pct:.0f}% over)")

    # --- PRA vs each opponent ---
    by_opp = defaultdict(list)
    for g in games:
        by_opp[g["opponent"]].append(g["pra"])

    print(f"\n{'Opponent':<22} {'GP':>3} {'Avg PRA':>8}")
    print("-" * 35)
    for opp in sorted(by_opp, key=lambda o: sum(by_opp[o]) / len(by_opp[o]),
                      reverse=True):
        vals = by_opp[opp]
        print(f"{opp:<22} {len(vals):>3} {sum(vals) / len(vals):>8.1f}")


if __name__ == "__main__":
    main()
