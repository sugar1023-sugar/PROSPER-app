import React, { useEffect, useRef, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import { Chess, type Square } from 'chess.js';
import { API_BASE_URL } from '../api';

interface RoomState {
  code: string;
  fen: string;
  history: string[];
  turn: 'w' | 'b';
  clocks: { w: number; b: number };
  players: {
    white: { id: string; name: string };
    black: { id: string; name: string } | null;
  };
  finished: boolean;
  result: 'w' | 'b' | 'draw' | null;
  spectatorCount: number;
  tournament?: { title: string } | null;
}

interface Props {
  token: string;
  onBack: () => void;
}

const PIECES: Record<string, string> = {
  wk: '♔', wq: '♕', wr: '♖', wb: '♗', wn: '♘', wp: '♙',
  bk: '♚', bq: '♛', br: '♜', bb: '♝', bn: '♞', bp: '♟'
};

const files = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];

function formatClock(ms: number) {
  const seconds = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

export default function ChessSpectator({ token, onBack }: Props) {
  const [socket, setSocket] = useState<Socket | null>(null);
  const watchedRoomCodeRef = useRef('');
  const [code, setCode] = useState('');
  const [room, setRoom] = useState<RoomState | null>(null);
  const [message, setMessage] = useState('Connect to a live chess game using its room code.');
  const [connected, setConnected] = useState(false);
  const [busy, setBusy] = useState(false);
  const [spectators, setSpectators] = useState(0);

  useEffect(() => {
    const connection = io(API_BASE_URL, { auth: { token } });
    setSocket(connection);

    connection.on('connect', () => {
      setConnected(true);

      const watchedCode = watchedRoomCodeRef.current;
      if (!watchedCode) {
        setMessage('Connected. Enter a live game room code.');
        return;
      }

      setBusy(true);
      setMessage('Connection restored. Rejoining the live game...');
      connection.emit('chess:watch-room', watchedCode, (response: any) => {
        setBusy(false);
        if (!response.success) {
          watchedRoomCodeRef.current = '';
          setRoom(null);
          setSpectators(0);
          setMessage(response.error || 'Could not rejoin this game.');
          return;
        }

        setRoom(response.state);
        setSpectators(response.spectatorCount || 0);
        setMessage('You are watching this match live.');
      });
    });

    connection.on('disconnect', () => {
      setConnected(false);
      setMessage('Disconnected. Trying to reconnect...');
    });

    connection.on('connect_error', error => {
      setMessage(error.message || 'Could not connect to multiplayer.');
    });

    connection.on('chess:state', (state: RoomState) => {
      setRoom(state);
      setSpectators(state.spectatorCount || 0);
    });

    connection.on('chess:clock', (clocks: RoomState['clocks']) => {
      setRoom(current => current ? { ...current, clocks } : current);
    });

    connection.on('chess:spectators', (count: number) => {
      setSpectators(count);
    });

    return () => {
      connection.emit('chess:leave-room');
      connection.disconnect();
    };
  }, [token]);

  function watchGame(event: React.FormEvent) {
    event.preventDefault();
    if (!socket || !connected || code.trim().length !== 6) return;

    setBusy(true);
    setMessage('Looking for the live game...');

    if (watchedRoomCodeRef.current) {
      socket.emit('chess:leave-room');
      watchedRoomCodeRef.current = '';
    }

    const requestedCode = code.trim().toUpperCase();
    socket.emit('chess:watch-room', requestedCode, (response: any) => {
      setBusy(false);
      if (!response.success) {
        watchedRoomCodeRef.current = '';
        setRoom(null);
        setMessage(response.error || 'Could not watch this game.');
        return;
      }

      watchedRoomCodeRef.current = response.state.code;
      setRoom(response.state);
      setSpectators(response.spectatorCount || 0);
      setCode(response.state.code);
      setMessage('You are watching this match live.');
    });
  }

  const game = room ? new Chess(room.fen) : null;

  return (
    <main className="chess-page" style={{ maxWidth: 1050, margin: '0 auto', padding: '30px 16px' }}>
      <button className="chess-back-button" onClick={onBack}>← Back to Chess</button>

      <header style={{ textAlign: 'center', margin: '25px 0' }}>
        <div style={{ fontSize: 48 }}>👀</div>
        <h1>Chess Spectator Mode</h1>
        <p>Watch live TechStore Chess matches without controlling the board.</p>
        <p>{connected ? '🟢 Connected' : '🔴 Connecting...'}</p>
      </header>

      <section className="chess-panel" style={{ maxWidth: 520, margin: '0 auto 24px', padding: 22 }}>
        <h2>Watch a Game</h2>
        <form onSubmit={watchGame} style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <input
            value={code}
            onChange={event => setCode(event.target.value.toUpperCase())}
            placeholder="Enter 6-character room code"
            maxLength={6}
            required
            style={{ flex: '1 1 200px', padding: 12, borderRadius: 8 }}
          />
          <button type="submit" disabled={!connected || busy || code.trim().length !== 6}>
            {busy ? 'Connecting...' : 'Watch Game'}
          </button>
        </form>
        <p role="status">{message}</p>
      </section>

      {room && game && (
        <section className="chess-layout">
          <div className="chess-main">
            <div className="chess-player-bar">
              <span>♚ {room.players.black?.name || 'Waiting for Black'}</span>
              <strong>{formatClock(room.clocks.b)}</strong>
            </div>

            <div className="chess-board" aria-label="Read-only spectator chess board">
              {Array.from({ length: 8 }, (_, rowIndex) =>
                Array.from({ length: 8 }, (_, colIndex) => {
                  const rank = 8 - rowIndex;
                  const fileIndex = colIndex;
                  const square = `${files[fileIndex]}${rank}` as Square;
                  const piece = game.get(square);
                  const isLight = (fileIndex + rank) % 2 === 1;

                  return (
                    <div
                      key={square}
                      aria-label={`${square}${piece ? ` ${piece.color === 'w' ? 'white' : 'black'} ${piece.type}` : ''}`}
                      className={`chess-square ${isLight ? 'light' : 'dark'}`}
                      style={{ cursor: 'default' }}
                    >
                      {piece && (
                        <span className={`chess-piece ${piece.color === 'w' ? 'white-piece' : 'black-piece'}`}>
                          {PIECES[piece.color + piece.type]}
                        </span>
                      )}
                      {colIndex === 0 && <small className="chess-rank">{rank}</small>}
                      {rowIndex === 7 && <small className="chess-file">{files[fileIndex]}</small>}
                    </div>
                  );
                })
              )}
            </div>

            <div className="chess-player-bar">
              <span>♔ {room.players.white.name}</span>
              <strong>{formatClock(room.clocks.w)}</strong>
            </div>

            <div className="chess-panel" style={{ marginTop: 16, padding: 16 }}>
              <p><strong>Room:</strong> {room.code}</p>
              <p><strong>Spectators:</strong> 👀 {spectators}</p>
              <p><strong>Turn:</strong> {room.finished ? 'Game finished' : room.turn === 'w' ? 'White' : 'Black'}</p>
              {room.finished && (
                <p><strong>Result:</strong> {room.result === 'draw' ? 'Draw' : room.result === 'w' ? 'White wins' : 'Black wins'}</p>
              )}
              {room.tournament && <p><strong>Tournament:</strong> {room.tournament.title}</p>}
            </div>
          </div>

          <aside className="chess-panel" style={{ padding: 18, minWidth: 220 }}>
            <h3>Live Move History</h3>
            {room.history.length === 0 ? <p>No moves yet.</p> : (
              <ol style={{ paddingLeft: 25 }}>
                {room.history.map((move, index) => (
                  <li key={index}>{move}</li>
                ))}
              </ol>
            )}
            <p style={{ fontSize: 13, opacity: 0.75 }}>Spectator mode is read-only. You cannot move pieces or resign.</p>
          </aside>
        </section>
      )}
    </main>
  );
}
