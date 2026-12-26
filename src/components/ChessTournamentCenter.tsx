import React, { useEffect, useState } from 'react';
import { API_BASE_URL } from '../api';

interface Props {
  token: string;
  onBack: () => void;
  onPlayMatch: (details: {
    tournamentId: string;
    matchId: string;
    color: 'w' | 'b';
  }) => void;
}

export default function ChessTournamentCenter({ token, onBack, onPlayMatch }: Props) {
  const [tournaments, setTournaments] = useState<any[]>([]);
  const [selected, setSelected] = useState<any>(null);
  const [currentUserId, setCurrentUserId] = useState('');
  const [title, setTitle] = useState('');
  const [maxPlayers, setMaxPlayers] = useState(8);
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);

  const headers = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`
  };

  async function loadTournaments() {
    try {
      const response = await fetch(`${API_BASE_URL}/api/arcade/chess-tournaments`, { headers });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || 'Could not load tournaments.');
      setTournaments(data.tournaments || []);
    } catch (error: any) {
      setMessage(error.message);
    }
  }

  async function openTournament(id: string) {
    try {
      setLoading(true);
      const response = await fetch(`${API_BASE_URL}/api/arcade/chess-tournaments/${id}`, { headers });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || 'Could not load tournament.');
      setSelected(data.tournament);
      setCurrentUserId(String(data.currentUserId));
      setMessage('');
    } catch (error: any) {
      setMessage(error.message);
    } finally {
      setLoading(false);
    }
  }

  async function createTournament(event: React.FormEvent) {
    event.preventDefault();
    try {
      setLoading(true);
      const response = await fetch(`${API_BASE_URL}/api/arcade/chess-tournaments`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ title, maxPlayers })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || 'Could not create tournament.');
      setTitle('');
      setMessage('Tournament created successfully.');
      await loadTournaments();
      await openTournament(String(data.tournament._id));
    } catch (error: any) {
      setMessage(error.message);
    } finally {
      setLoading(false);
    }
  }

  async function tournamentAction(action: 'join' | 'start') {
    if (!selected) return;
    try {
      setLoading(true);
      const id = String(selected._id);
      const response = await fetch(`${API_BASE_URL}/api/arcade/chess-tournaments/${id}/${action}`, {
        method: 'POST',
        headers
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || `Could not ${action} tournament.`);
      setMessage(action === 'join' ? 'You joined the tournament.' : 'Tournament started!');
      await loadTournaments();
      await openTournament(id);
    } catch (error: any) {
      setMessage(error.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadTournaments();
  }, [token]);

  const participants = selected?.participants || [];
  const joined = participants.some((p: any) => String(p.user_id) === currentUserId);
  const creator = selected && String(selected.createdBy) === currentUserId;

  return (
    <main className="chess-page" style={{ maxWidth: 1050, margin: '0 auto', padding: '30px 16px' }}>
      <button className="chess-back-button" onClick={onBack}>← Back to Chess</button>

      <header style={{ textAlign: 'center', margin: '25px 0' }}>
        <div style={{ fontSize: 48 }}>🏆</div>
        <h1>Chess Tournament Center</h1>
        <p>Create competitions, join other players and climb the standings.</p>
      </header>

      {message && <p role="status" className="chess-panel" style={{ padding: 12 }}>{message}</p>}

      <section className="chess-panel" style={{ padding: 20, marginBottom: 24 }}>
        <h2>Create a Tournament</h2>
        <form onSubmit={createTournament} style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
          <input
            value={title}
            onChange={event => setTitle(event.target.value)}
            placeholder="Tournament name"
            maxLength={70}
            required
            style={{ flex: '1 1 220px', padding: 12, borderRadius: 8 }}
          />
          <select value={maxPlayers} onChange={event => setMaxPlayers(Number(event.target.value))} style={{ padding: 12 }}>
            {[2, 4, 6, 8, 10, 12, 16, 20, 24, 32].map(n => <option key={n} value={n}>{n} players</option>)}
          </select>
          <button type="submit" disabled={loading}>Create Tournament</button>
        </form>
      </section>

      <section style={{ marginBottom: 28 }}>
        <h2>Available Tournaments</h2>
        {tournaments.length === 0 ? <p>No tournaments yet. Create the first one!</p> : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', gap: 14 }}>
            {tournaments.map(t => (
              <button key={t.id} onClick={() => openTournament(t.id)} style={{
                textAlign: 'left', padding: 16, borderRadius: 12,
                border: '1px solid #cbd5e1', background: 'var(--card-bg, #fff)',
                color: 'var(--text-color, #172033)', cursor: 'pointer'
              }}>
                <strong>{t.title}</strong>
                <p>{t.players}/{t.maxPlayers} players</p>
                <small>{String(t.status).toUpperCase()}</small>
                {t.champion && <p>🏆 Champion: {t.champion.name || t.champion}</p>}
              </button>
            ))}
          </div>
        )}
      </section>

      {selected && (
        <section className="chess-panel" style={{ padding: 20 }}>
          <h2>{selected.title}</h2>
          <p>{participants.length}/{selected.maxPlayers} players · {selected.status}</p>

          {!joined && selected.status === 'open' && (
            <button disabled={loading || participants.length >= selected.maxPlayers} onClick={() => tournamentAction('join')}>
              Join Tournament
            </button>
          )}
          {creator && selected.status === 'open' && (
            <button disabled={loading || participants.length < 2} onClick={() => tournamentAction('start')} style={{ marginLeft: 10 }}>
              Start Tournament
            </button>
          )}

          <h3>Standings</h3>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
              <thead><tr>
                <th style={{ padding: 10 }}>Player</th><th style={{ padding: 10 }}>Points</th>
                <th style={{ padding: 10 }}>W</th><th style={{ padding: 10 }}>D</th><th style={{ padding: 10 }}>L</th>
              </tr></thead>
              <tbody>
                {[...participants].sort((a: any, b: any) =>
                  b.points - a.points || b.wins - a.wins || b.draws - a.draws
                ).map((p: any) => (
                  <tr key={String(p._id || p.user_id)}>
                    <td style={{ padding: 10 }}>{p.name}</td><td style={{ padding: 10 }}>{p.points}</td>
                    <td style={{ padding: 10 }}>{p.wins}</td><td style={{ padding: 10 }}>{p.draws}</td>
                    <td style={{ padding: 10 }}>{p.losses}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <h3>Fixtures</h3>
          {(selected.rounds || []).map((round: any) => (
            <div key={round._id || round.number} style={{ marginBottom: 16 }}>
              <h4>Round {round.number}</h4>
              {(round.matches || []).map((match: any) => {
                if (match.status === 'bye') {
                  return <p key={match._id}>{match.white.name} — BYE (3 points)</p>;
                }
                const isWhite = String(match.white.user_id) === currentUserId;
                const isBlack = String(match.black.user_id) === currentUserId;
                const canPlay = (isWhite || isBlack) && match.status !== 'completed';
                return (
                  <div key={match._id} style={{
                    display: 'flex', justifyContent: 'space-between', gap: 12,
                    flexWrap: 'wrap', padding: 12, borderBottom: '1px solid #e2e8f0'
                  }}>
                    <span>{match.white.name} vs {match.black.name}</span>
                    <span>{match.status}</span>
                    {canPlay && <button onClick={() => onPlayMatch({
                      tournamentId: String(selected._id),
                      matchId: String(match._id),
                      color: isWhite ? 'w' : 'b'
                    })}>{isWhite ? 'Open Match' : 'Join Match'}</button>}
                    {match.status === 'playing' && match.roomCode && (
                      <small>Room: {match.roomCode}</small>
                    )}
                  </div>
                );
              })}
            </div>
          ))}
        </section>
      )}
    </main>
  );
}
