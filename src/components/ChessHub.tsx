import React, { useState } from 'react';
import ChessGame from './ChessGame';
import ChessMultiplayer from './ChessMultiplayer';
import ChessProfile from './ChessProfile';
import ChessTournamentCenter from './ChessTournamentCenter';
import ChessSpectator from './ChessSpectator';

interface TournamentMatch {
  tournamentId: string;
  matchId: string;
  color: 'w' | 'b';
}

interface Props {
  playerName: string;
  token: string;
  onBack: () => void;
}

export default function ChessHub({ playerName, token, onBack }: Props) {
  const [mode, setMode] = useState<'menu' | 'computer' | 'friend' | 'tournaments' | 'tournament-match' | 'spectator'>('menu');
  const [tournamentMatch, setTournamentMatch] = useState<TournamentMatch | null>(null);

  if (mode === 'computer') {
    return <ChessGame playerName={playerName} token={token} onBack={() => setMode('menu')} />;
  }

  if (mode === 'friend') {
    return <ChessMultiplayer playerName={playerName} token={token} onBack={() => setMode('menu')} />;
  }

  if (mode === 'tournaments') {
    return (
      <ChessTournamentCenter
        token={token}
        onBack={() => setMode('menu')}
        onPlayMatch={details => {
          setTournamentMatch(details);
          setMode('tournament-match');
        }}
      />
    );
  }

  if (mode === 'tournament-match' && tournamentMatch) {
    return (
      <ChessMultiplayer
        playerName={playerName}
        token={token}
        tournamentMatch={tournamentMatch}
        onBack={() => setMode('tournaments')}
      />
    );
  }

  if (mode === 'spectator') {
    return <ChessSpectator token={token} onBack={() => setMode('menu')} />;
  }

  return (
    <main className="chess-page" style={{ maxWidth: 1000, margin: '0 auto', padding: '35px 16px' }}>
      <button className="chess-back-button" onClick={onBack}>← Back to TechStore Arcade</button>

      <header style={{ textAlign: 'center', margin: '35px 0' }}>
        <div style={{ fontSize: 54 }}>♟️</div>
        <h1>TechStore Chess</h1>
        <p>Choose how you want to play.</p>
      </header>

      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
        gap: 22
      }}>
        <button onClick={() => setMode('computer')} style={cardStyle}>
          <div style={{ fontSize: 42 }}>🤖</div>
          <h2>Play Computer</h2>
          <p>Practice against Easy, Medium and Hard difficulty.</p>
        </button>

        <button onClick={() => setMode('friend')} style={cardStyle}>
          <div style={{ fontSize: 42 }}>👥</div>
          <h2>Play a Friend</h2>
          <p>Create a room or join a friend using a room code.</p>
        </button>

        <button onClick={() => setMode('tournaments')} style={cardStyle}>
          <div style={{ fontSize: 42 }}>🏆</div>
          <h2>Tournament Center</h2>
          <p>Create tournaments, join competitions and view fixtures and standings.</p>
        </button>
        <button onClick={() => setMode('spectator')} style={cardStyle}>
          <div style={{ fontSize: 42 }}>👀</div>
          <h2>Watch a Live Game</h2>
          <p>Follow a friend's or tournament match using its room code.</p>
        </button>
      </div>

      <ChessProfile playerName={playerName} token={token} />
    </main>
  );
}

const cardStyle: React.CSSProperties = {
  padding: 30,
  borderRadius: 14,
  border: '1px solid #cbd5e1',
  background: 'var(--card-bg, #fff)',
  color: 'var(--text-color, #172033)',
  cursor: 'pointer'
};
