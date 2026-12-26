import React, { useEffect, useState } from 'react';
import { API_BASE_URL } from '../api';

interface Match {
  opponent: string;
  yourColor: string;
  result: 'win' | 'loss' | 'draw';
  completedAt: string;
}

interface Achievement {
  name: string;
  description: string;
  earned: boolean;
}

interface PlayerStats {
  totalGames: number;
  wins: number;
  losses: number;
  draws: number;
  winPercentage: number;
  favouriteColor: string;
  ranking: {
    title: string;
    nextTitle: string;
    gamesNeeded: number;
    winsNeeded: number;
    progressPercent: number;
  };
  achievements: Achievement[];
  recentMatches: Match[];
  tournamentStats: {
    tournamentsPlayed: number;
    championships: number;
    runnerUps: number;
    totalPoints: number;
    activeTournaments: number;
    bestFinish: string;
  };
}

interface LeaderboardPlayer {
  rank: number;
  playerName: string;
  gamesPlayed: number;
  wins: number;
  losses: number;
  draws: number;
  winPercentage: number;
  favouriteColor: string;
  rankingTitle: string;
}

interface Props {
  playerName: string;
  token: string;
}

const panelStyle: React.CSSProperties = {
  background: '#111827',
  border: '1px solid #263244',
  borderRadius: 14,
  padding: 20,
  color: '#f9fafb'
};

const statStyle: React.CSSProperties = {
  background: '#1f2937',
  borderRadius: 12,
  padding: 16,
  textAlign: 'center'
};

export default function ChessProfile({ playerName, token }: Props) {
  const [stats, setStats] = useState<PlayerStats | null>(null);
  const [leaderboard, setLeaderboard] = useState<LeaderboardPlayer[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;

    async function loadDashboard() {
      setLoading(true);
      setError('');

      try {
        const [profileResponse, leaderboardResponse] = await Promise.all([
          fetch(`${API_BASE_URL}/api/arcade/chess-profile`, {
            headers: { Authorization: `Bearer ${token}` }
          }),
          fetch(`${API_BASE_URL}/api/arcade/chess-leaderboard`)
        ]);

        if (!profileResponse.ok) {
          throw new Error('Could not load your chess profile. Please sign in again.');
        }

        if (!leaderboardResponse.ok) {
          throw new Error('Could not load the chess leaderboard.');
        }

        const profileData = await profileResponse.json();
        const leaderboardData = await leaderboardResponse.json();

        if (active) {
          setStats(profileData);
          setLeaderboard(leaderboardData.leaderboard || []);
        }
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : 'Unable to load chess statistics.');
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    if (token) loadDashboard();
    else {
      setError('Please sign in to view your chess profile.');
      setLoading(false);
    }

    return () => {
      active = false;
    };
  }, [token]);

  const resultColor = (result: string) =>
    result === 'win' ? '#22c55e' : result === 'loss' ? '#ef4444' : '#fbbf24';

  return (
    <section style={{ marginTop: 34, display: 'grid', gap: 20 }}>
      <div style={{ textAlign: 'center' }}>
        <h2 style={{ color: '#f97316', marginBottom: 6 }}>Chess Player Profile</h2>
        <p style={{ color: '#9ca3af', margin: 0 }}>
          Welcome, {playerName}. Track your multiplayer performance.
        </p>
      </div>

      {loading && <p style={{ textAlign: 'center', color: '#9ca3af' }}>Loading chess statistics...</p>}
      {error && <p role="alert" style={{ color: '#fca5a5', textAlign: 'center' }}>{error}</p>}

      {!loading && stats && (
        <>
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(125px, 1fr))',
            gap: 12
          }}>
            {[
              ['Games', stats.totalGames],
              ['Wins', stats.wins],
              ['Losses', stats.losses],
              ['Draws', stats.draws],
              ['Win rate', `${stats.winPercentage}%`],
              ['Favourite colour', stats.favouriteColor]
            ].map(([label, value]) => (
              <div key={String(label)} style={statStyle}>
                <div style={{ color: '#9ca3af', fontSize: 13 }}>{label}</div>
                <div style={{ color: '#fff', fontSize: 23, fontWeight: 700, marginTop: 8 }}>
                  {value}
                </div>
              </div>
            ))}
          </div>

          <div style={panelStyle}>
            <h3 style={{ marginTop: 0, color: '#f97316' }}>Your Chess Rank</h3>
            <div style={{
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 12
            }}>
              <div>
                <div style={{ fontSize: 25, fontWeight: 800, color: '#fbbf24' }}>
                  {stats.ranking.title}
                </div>
                <p style={{ color: '#9ca3af', marginBottom: 0 }}>
                  {stats.ranking.nextTitle === 'Maximum rank reached'
                    ? 'You have reached the highest rank!'
                    : `Next rank: ${stats.ranking.nextTitle}`}
                </p>
              </div>
              <div style={{ color: '#f9fafb', fontWeight: 700 }}>
                {stats.ranking.progressPercent}% progress
              </div>
            </div>

            <div style={{
              height: 12,
              background: '#374151',
              borderRadius: 20,
              overflow: 'hidden',
              marginTop: 14
            }}>
              <div style={{
                width: `${stats.ranking.progressPercent}%`,
                height: '100%',
                background: '#f97316',
                borderRadius: 20,
                transition: 'width 0.3s ease'
              }} />
            </div>

            {stats.ranking.nextTitle !== 'Maximum rank reached' && (
              <p style={{ color: '#9ca3af', fontSize: 13, marginBottom: 0 }}>
                {stats.ranking.gamesNeeded} more matches and {stats.ranking.winsNeeded} more wins needed for your next rank.
              </p>
            )}

            <h3 style={{ color: '#f97316', marginTop: 24 }}>Achievement Badges</h3>
            <div style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
              gap: 12
            }}>
              {stats.achievements.map(achievement => (
                <div
                  key={achievement.name}
                  style={{
                    padding: 14,
                    borderRadius: 12,
                    border: `1px solid ${achievement.earned ? '#d97706' : '#374151'}`,
                    background: achievement.earned ? '#422006' : '#1f2937',
                    opacity: achievement.earned ? 1 : 0.65
                  }}
                >
                  <div style={{ fontSize: 22 }}>
                    {achievement.earned ? '🏅' : '🔒'}
                  </div>
                  <div style={{
                    color: achievement.earned ? '#fbbf24' : '#d1d5db',
                    fontWeight: 700,
                    marginTop: 6
                  }}>
                    {achievement.name}
                  </div>
                  <div style={{ color: '#9ca3af', fontSize: 12, marginTop: 4 }}>
                    {achievement.description}
                  </div>
                  <div style={{
                    color: achievement.earned ? '#86efac' : '#9ca3af',
                    fontSize: 11,
                    marginTop: 8,
                    fontWeight: 700
                  }}>
                    {achievement.earned ? 'UNLOCKED' : 'LOCKED'}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div style={panelStyle}>
            <h3 style={{ marginTop: 0, color: '#f97316' }}>Tournament Statistics</h3>
            <p style={{ color: '#9ca3af', marginTop: -6 }}>
              Your performance across TechStore Chess tournaments.
            </p>
            <div style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))',
              gap: 12
            }}>
              {[
                ['Tournaments Played', stats.tournamentStats.tournamentsPlayed],
                ['Championships', stats.tournamentStats.championships],
                ['Runner-up Finishes', stats.tournamentStats.runnerUps],
                ['Total Points', stats.tournamentStats.totalPoints],
                ['Active Tournaments', stats.tournamentStats.activeTournaments],
                ['Best Finish', stats.tournamentStats.bestFinish]
              ].map(([label, value]) => (
                <div key={String(label)} style={statStyle}>
                  <div style={{ color: '#9ca3af', fontSize: 13 }}>{label}</div>
                  <div style={{
                    color: '#fff',
                    fontSize: 21,
                    fontWeight: 700,
                    marginTop: 8
                  }}>
                    {value}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div style={panelStyle}>
            <h3 style={{ marginTop: 0, color: '#f97316' }}>Recent Opponents</h3>
            {stats.recentMatches.length === 0 ? (
              <p style={{ color: '#9ca3af' }}>No completed multiplayer matches yet. Play a friend to get started!</p>
            ) : (
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 420 }}>
                  <thead>
                    <tr style={{ color: '#9ca3af', textAlign: 'left' }}>
                      <th style={{ padding: 10 }}>Opponent</th>
                      <th style={{ padding: 10 }}>Colour</th>
                      <th style={{ padding: 10 }}>Result</th>
                      <th style={{ padding: 10 }}>Date</th>
                    </tr>
                  </thead>
                  <tbody>
                    {stats.recentMatches.map((match, index) => (
                      <tr key={`${match.completedAt}-${index}`} style={{ borderTop: '1px solid #374151' }}>
                        <td style={{ padding: 10 }}>{match.opponent}</td>
                        <td style={{ padding: 10, textTransform: 'capitalize' }}>{match.yourColor}</td>
                        <td style={{ padding: 10, color: resultColor(match.result), fontWeight: 700, textTransform: 'capitalize' }}>
                          {match.result}
                        </td>
                        <td style={{ padding: 10, color: '#9ca3af' }}>
                          {new Date(match.completedAt).toLocaleDateString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div style={panelStyle}>
            <h3 style={{ marginTop: 0, color: '#f97316' }}>Multiplayer Chess Leaderboard</h3>
            {leaderboard.length === 0 ? (
              <p style={{ color: '#9ca3af' }}>No multiplayer rankings yet. Complete a match to appear here.</p>
            ) : (
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 600 }}>
                  <thead>
                    <tr style={{ color: '#9ca3af', textAlign: 'left' }}>
                      <th style={{ padding: 10 }}>Rank</th>
                      <th style={{ padding: 10 }}>Player</th>
                      <th style={{ padding: 10 }}>Games</th>
                      <th style={{ padding: 10 }}>W</th>
                      <th style={{ padding: 10 }}>L</th>
                      <th style={{ padding: 10 }}>D</th>
                      <th style={{ padding: 10 }}>Win rate</th>
                      <th style={{ padding: 10 }}>Title</th>
                    </tr>
                  </thead>
                  <tbody>
                    {leaderboard.map(player => (
                      <tr
                        key={player.rank}
                        style={{
                          borderTop: '1px solid #374151',
                          background: player.playerName === playerName ? '#263244' : 'transparent'
                        }}
                      >
                        <td style={{ padding: 10, color: '#f97316', fontWeight: 700 }}>#{player.rank}</td>
                        <td style={{ padding: 10, fontWeight: player.playerName === playerName ? 700 : 400 }}>
                          {player.playerName}{player.playerName === playerName ? ' (You)' : ''}
                        </td>
                        <td style={{ padding: 10 }}>{player.gamesPlayed}</td>
                        <td style={{ padding: 10 }}>{player.wins}</td>
                        <td style={{ padding: 10 }}>{player.losses}</td>
                        <td style={{ padding: 10 }}>{player.draws}</td>
                        <td style={{ padding: 10 }}>{player.winPercentage}%</td>
                        <td style={{ padding: 10, color: '#fbbf24', fontWeight: 700 }}>
                          {player.rankingTitle}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </section>
  );
}
