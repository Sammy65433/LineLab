"""
Matchup Lookup — simplified PRA version

Idea: coach asks "LeBron vs Miami Heat" → show the opponent's
defensive rankings at each position, ordered by what matters
most for THAT player's position.

This version uses plain Python dicts (no Pinecone needed).
The same data structure maps 1:1 onto Pinecone records:
    id       -> record ID
    metadata -> the metadata dict
Then `index.fetch(ids=["mia-heat"])` replaces `TEAMS["mia-heat"]`.
"""

# ---- Sample data: defensive rankings per team -------------------------
# Lower number = better rank (1st is best defense).
# PRA = defensive rating, higher is better (simplified).

TEAMS = {
    "mia-heat": {
        "team": "Miami Heat",
        "pra": 112.3,
        "overall_def_rank": 5,
        "sg_def_rank": 8,
        "sf_def_rank": 10,
        "pf_def_rank": 11,
        "frontcourt_def_rank": 7,
        "c_def_rank": 6,
    },
    "bos-celtics": {
        "team": "Boston Celtics",
        "pra": 114.1,
        "overall_def_rank": 2,
        "sg_def_rank": 3,
        "sf_def_rank": 4,
        "pf_def_rank": 5,
        "frontcourt_def_rank": 3,
        "c_def_rank": 4,
    },
    "den-nuggets": {
        "team": "Denver Nuggets",
        "pra": 110.8,
        "overall_def_rank": 14,
        "sg_def_rank": 15,
        "sf_def_rank": 18,
        "pf_def_rank": 12,
        "frontcourt_def_rank": 10,
        "c_def_rank": 9,
    },
}

# ---- Players -----------------------------------------------------------
# position decides which defensive rankings matter most, in order.

PLAYERS = {
    "lebron":  {"name": "LeBron James",  "position": "SF", "team": "LAL"},
    "curry":   {"name": "Stephen Curry", "position": "PG", "team": "GSW"},
    "jokic":   {"name": "Nikola Jokic",  "position": "C",  "team": "DEN"},
    "tatum":   {"name": "Jayson Tatum",  "position": "PF", "team": "BOS"},
}

# Which opponent rankings matter most, per player position.
# The player's own position is checked first (who guards HIM directly),
# then help positions, then the whole frontcourt.
POSITION_PRIORITY = {
    "PG": ["sg_def_rank", "sf_def_rank", "frontcourt_def_rank"],
    "SG": ["sg_def_rank", "sf_def_rank", "frontcourt_def_rank"],
    "SF": ["sf_def_rank", "pf_def_rank", "frontcourt_def_rank"],
    "PF": ["pf_def_rank", "sf_def_rank", "frontcourt_def_rank"],
    "C":  ["c_def_rank", "pf_def_rank", "frontcourt_def_rank"],
}

POSITION_LABELS = {
    "sg_def_rank": "SG defender",
    "sf_def_rank": "SF defender",
    "pf_def_rank": "PF defender",
    "c_def_rank": "C defender",
    "frontcourt_def_rank": "Frontcourt",
}


def matchup(player_id: str, opponent_id: str) -> None:
    """Print the opponent's defensive rankings vs this player."""
    player = PLAYERS[player_id]
    team = TEAMS[opponent_id]

    print(f"\n{player['name']} ({player['position']}) "
          f"vs {team['team']}  |  Opponent PRA: {team['pra']}")
    print(f"{'Matchup':<18} {'Opp rank':>9}")
    print("-" * 28)

    for key in POSITION_PRIORITY[player["position"]]:
        label = POSITION_LABELS[key]
        rank = team[key]
        # lower rank number = tougher matchup for the player
        verdict = "tough" if rank <= 10 else "average" if rank <= 18 else "favorable"
        print(f"{label:<18} #{rank:<8} {verdict}")


# ---- Run some matchups -------------------------------------------------

if __name__ == "__main__":
    matchup("lebron", "mia-heat")     # LeBron vs Heat
    matchup("jokic",  "bos-celtics")  # Jokic vs Celtics
    matchup("curry",  "den-nuggets")  # Curry vs Nuggets
