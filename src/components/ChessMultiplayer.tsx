import React, { useEffect, useRef, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import { Chess, type Square } from 'chess.js';
import { API_BASE_URL } from '../api';

interface Props {
  playerName: string;
  token: string;
  onBack: () => void;
  tournamentMatch?: {
    tournamentId: string;
    matchId: string;
    color: 'w' | 'b';
  };
}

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
  playersJoined?: boolean;
  connectedPlayers?: { w: boolean; b: boolean };
  opponentConnected?: boolean;
  finished: boolean;
  result: 'w' | 'b' | 'draw' | null;
  drawOffer?: { from: 'w' | 'b'; name: string } | null;
  rematchOffer?: { from: 'w' | 'b'; name: string } | null;
}

const PIECES: Record<string, string> = {
  wk: '♔', wq: '♕', wr: '♖', wb: '♗', wn: '♘', wp: '♙',
  bk: '♚', bq: '♛', br: '♜', bb: '♝', bn: '♞', bp: '♟'
};

const PROMOTION_PIECES = [
  { type: 'q', name: 'Queen' },
  { type: 'r', name: 'Rook' },
  { type: 'b', name: 'Bishop' },
  { type: 'n', name: 'Knight' }
] as const;

export default function ChessMultiplayer({
  playerName,
  token,
  onBack,
  tournamentMatch
}: Props) {
  const socketRef = useRef<Socket | null>(null);
  const colorRef = useRef<'w' | 'b' | null>(null);
  const roomCodeRef = useRef<string>('');
  const hasConnectedRef = useRef(false);
  const [connected, setConnected] = useState(false);
  const [roomState, setRoomState] = useState<RoomState | null>(null);
  const [color, setColor] = useState<'w' | 'b' | null>(null);
  const [roomCode, setRoomCode] = useState('');
  const [joinCode, setJoinCode] = useState('');
  const [selected, setSelected] = useState<Square | null>(null);
  const [targets, setTargets] = useState<Square[]>([]);
  const [pendingPromotion, setPendingPromotion] = useState<{ from: Square; to: Square } | null>(null);
  const [message, setMessage] = useState('Connecting to multiplayer...');
  const [busy, setBusy] = useState(false);
  const [matchHistory, setMatchHistory] = useState<any[]>([]);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [replayMatch, setReplayMatch] = useState<any | null>(null);
  const [replayIndex, setReplayIndex] = useState(0);
  const [replayLoading, setReplayLoading] = useState(false);
  const tournamentId = tournamentMatch?.tournamentId ?? null;
  const tournamentMatchId = tournamentMatch?.matchId ?? null;
  const tournamentColor = tournamentMatch?.color ?? null;

  async function loadMatchHistory() {
    try {
      setHistoryLoading(true);
      const response = await fetch(`${API_BASE_URL}/api/arcade/chess-history`, {
        headers: { Authorization: `Bearer ${token}` }
      });

      if (!response.ok) throw new Error('Could not load match history.');

      const data = await response.json();
      setMatchHistory(data.history || []);
    } catch (error) {
      console.error('Chess match history:', error);
    } finally {
      setHistoryLoading(false);
    }
  }

  async function openReplay(matchId: string) {
    try {
      setReplayLoading(true);
      setReplayMatch(null);

      const response = await fetch(
        `${API_BASE_URL}/api/arcade/chess-history/${matchId}`,
        { headers: { Authorization: `Bearer ${token}` } }
      );

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.message || 'Could not load this match replay.');
      }

      setReplayMatch(data.match);
      setReplayIndex(0);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not load replay.');
    } finally {
      setReplayLoading(false);
    }
  }

  useEffect(() => {
    loadMatchHistory();
  }, [token]);

  useEffect(() => {
    const socket = io(API_BASE_URL, { auth: { token } });
    socketRef.current = socket;

    socket.on('connect', () => {
      const isReconnect = hasConnectedRef.current;
      hasConnectedRef.current = true;
      setConnected(true);

      if (roomCodeRef.current) {
        setMessage(isReconnect ? 'Connection restored. Rejoining your game...' : 'Rejoining your game...');

        socket.emit('chess:reconnect-room', roomCodeRef.current, (response: any) => {
          if (!response.success) {
            roomCodeRef.current = '';
            setRoomCode('');
            setRoomState(null);
            setColor(null);
            colorRef.current = null;
            setMessage(response.error || 'Could not restore your previous game.');
            return;
          }

          colorRef.current = response.color;
          setColor(response.color);
          setRoomState(response.state);
          roomCodeRef.current = response.state.code;
          setRoomCode(response.state.code);
          setSelected(null);
          setTargets([]);
          setMessage(response.state.finished
            ? response.state.result === 'draw'
              ? 'Game ended in a draw while you were disconnected.'
              : response.state.result === response.color
                ? 'You won while you were disconnected.'
                : 'Your opponent won while you were disconnected.'
            : isReconnect ? 'Game connection restored.' : 'Game rejoined.');
        });
      } else if (tournamentId && tournamentMatchId && tournamentColor) {
        setMessage('Connecting to your tournament fixture...');

        const event = tournamentColor === 'w'
          ? 'chess:create-tournament-room'
          : 'chess:join-tournament-room';

        socket.emit(event, {
          tournamentId,
          matchId: tournamentMatchId
        }, (response: any) => {
          if (!response.success) {
            setMessage(response.error || 'Could not enter tournament match.');
            return;
          }

          colorRef.current = response.color;
          setColor(response.color);
          setRoomState(response.state);
          roomCodeRef.current = response.state.code;
          setRoomCode(response.state.code);
          setMessage('Tournament match connected. Good luck!');
        });
      } else {
        setMessage('Connected. Create a room or join a friend.');
      }
    });

    socket.on('disconnect', () => {
      setConnected(false);
      setMessage('Disconnected. Trying to reconnect...');
    });

    socket.on('connect_error', (error) => {
      setMessage(roomCodeRef.current
        ? `Unable to reconnect yet. Retrying... ${error.message || ''}`.trim()
        : error.message || 'Could not connect to multiplayer.');
    });

    socket.on('chess:state', (state: RoomState) => {
      setRoomState(state);
      setSelected(null);
      setTargets([]);

      if (state.rematchOffer) {
        setMessage(
          state.rematchOffer.from === colorRef.current
            ? 'Rematch request sent. Waiting for your opponent.'
            : `${state.rematchOffer.name} wants a rematch!`
        );
      } else if (state.drawOffer) {
        setMessage(
          state.drawOffer.from === colorRef.current
            ? 'Draw offer sent. Waiting for your opponent.'
            : `${state.drawOffer.name} offered a draw.`
        );
      } else if (state.finished) {
        setMessage(
          state.result === 'draw'
            ? 'The game ended in a draw.'
            : state.result === colorRef.current
              ? 'You won!'
              : 'Your opponent won.'
        );
      } else if (!state.players.black) {
        setMessage('Waiting for your friend to join...');
      } else if (state.opponentConnected === false) {
        setMessage('Your opponent disconnected. Waiting for them to reconnect...');
      } else {
        setMessage(state.turn === colorRef.current ? 'Your turn.' : "Your opponent's turn.");
      }
    });

    socket.on('chess:clock', (clocks: RoomState['clocks']) => {
      setRoomState(current => current ? { ...current, clocks } : current);
    });

    socket.on('chess:rematch-created', (data: any) => {
      colorRef.current = data.color;
      setColor(data.color);
      setRoomState(data.state);
      roomCodeRef.current = data.code;
      setRoomCode(data.code);
      setSelected(null);
      setTargets([]);
      setMessage('Rematch accepted! Your new game is ready.');
    });

    socket.on('chess:state', (state: RoomState) => {
      if (state.finished) loadMatchHistory();
    });

    return () => {
      socket.emit('chess:leave-room');
      socket.disconnect();
      socketRef.current = null;
    };
  }, [token, tournamentId, tournamentMatchId, tournamentColor]);

  useEffect(() => {
    if (!tournamentId || !roomState?.finished) return;

    setMessage('Match finished. Returning to Tournament Center in 3 seconds...');
    const returnTimer = window.setTimeout(() => {
      onBack();
    }, 3000);

    return () => window.clearTimeout(returnTimer);
  }, [roomState?.finished, tournamentId, onBack]);

  function createRoom() {
    const socket = socketRef.current;
    if (!socket?.connected) return setMessage('Please wait for the connection.');
    setBusy(true);

    socket.emit('chess:create-room', (response: any) => {
      setBusy(false);
      if (!response.success) return setMessage(response.error);
      colorRef.current = response.color;
      setColor(response.color);
      setRoomState(response.state);
      roomCodeRef.current = response.state.code;
      setRoomCode(response.state.code);
      setMessage('Room created. Share the code with your friend.');
    });
  }

  function joinRoom() {
    const socket = socketRef.current;
    if (!socket?.connected) return setMessage('Please wait for the connection.');
    if (joinCode.trim().length !== 6) return setMessage('Enter the six-character room code.');

    setBusy(true);
    socket.emit('chess:join-room', joinCode, (response: any) => {
      setBusy(false);
      if (!response.success) return setMessage(response.error);
      colorRef.current = response.color;
      setColor(response.color);
      setRoomState(response.state);
      roomCodeRef.current = response.state.code;
      setRoomCode(response.state.code);
      setMessage('You joined the game. Your turn will begin when it is White’s turn.');
    });
  }

  function handleSquareClick(square: Square) {
    if (!roomState || !color || roomState.finished || !roomState.players.black || pendingPromotion) return;
    if (roomState.turn !== color) return setMessage("Wait for your opponent's move.");

    const game = new Chess(roomState.fen);
    const piece = game.get(square);

    if (selected && targets.includes(square)) {
      const isPromotion = game.moves({ square: selected, verbose: true })
        .some(move => move.to === square && move.isPromotion());

      if (isPromotion) {
        setPendingPromotion({ from: selected, to: square });
        setMessage('Choose a piece for your pawn promotion.');
        return;
      }

      sendMove({ from: selected, to: square });
      return;
    }

    if (piece?.color === color) {
      const moves = game.moves({ square, verbose: true });
      setSelected(square);
      setTargets(moves.map(move => move.to));
      setMessage(moves.length ? 'Choose a highlighted square.' : 'No legal moves for that piece.');
    } else {
      setSelected(null);
      setTargets([]);
    }
  }

  function sendMove(move: { from: Square; to: Square; promotion?: typeof PROMOTION_PIECES[number]['type'] }) {
    socketRef.current?.emit(
      'chess:make-move',
      move,
      (response: any) => {
        if (!response.success) setMessage(response.error);
      }
    );
    setPendingPromotion(null);
    setSelected(null);
    setTargets([]);
  }

  function cancelPromotion() {
    setPendingPromotion(null);
    setSelected(null);
    setTargets([]);
    setMessage('Promotion cancelled. Select a move to try again.');
  }

  function completePromotion(promotion: typeof PROMOTION_PIECES[number]['type']) {
    if (!pendingPromotion) return;
    sendMove({ ...pendingPromotion, promotion });
  }

  function resign() {
    if (!roomState || roomState.finished) return;
    if (!window.confirm('Are you sure you want to resign?')) return;

    socketRef.current?.emit('chess:resign', (response: any) => {
      if (!response.success) setMessage(response.error || 'Could not resign.');
    });
  }

  function offerDraw() {
    socketRef.current?.emit('chess:draw-offer', (response: any) => {
      setMessage(response.success ? 'Draw offer sent.' : response.error);
    });
  }

  function respondToDraw(accepted: boolean) {
    socketRef.current?.emit('chess:draw-response', accepted, (response: any) => {
      if (!response.success) setMessage(response.error || 'Could not respond to draw offer.');
    });
  }

  function cancelDraw() {
    socketRef.current?.emit('chess:draw-cancel', (response: any) => {
      if (!response.success) setMessage(response.error || 'Could not cancel draw offer.');
    });
  }

  function requestRematch() {
    socketRef.current?.emit('chess:rematch-request', (response: any) => {
      setMessage(response.success ? 'Rematch request sent. Waiting for your opponent.' : response.error);
    });
  }

  function respondToRematch(accepted: boolean) {
    socketRef.current?.emit('chess:rematch-response', accepted, (response: any) => {
      if (!response.success) setMessage(response.error || 'Could not respond to rematch.');
      else if (!accepted) setMessage('Rematch declined.');
    });
  }

  const formatClock = (milliseconds: number) => {
    const seconds = Math.ceil(milliseconds / 1000);
    return `${Math.floor(seconds / 60).toString().padStart(2, '0')}:${(seconds % 60).toString().padStart(2, '0')}`;
  };

  const game = roomState ? new Chess(roomState.fen) : new Chess();
  const files = 'abcdefgh';

  // Rebuild the selected replay position from its saved moves.
  const replayGame = new Chess();
  if (replayMatch?.moves?.length) {
    replayMatch.moves.slice(0, replayIndex).forEach((move: any) => {
      replayGame.move({
        from: move.from,
        to: move.to,
        promotion: move.promotion || 'q'
      });
    });
  }

  const whiteConnection = roomState?.connectedPlayers?.w
    ? 'Connected'
    : roomState?.finished ? 'Disconnected'
      : roomState?.playersJoined ? 'Reconnecting' : 'Waiting';
  const blackConnection = roomState?.connectedPlayers?.b
    ? 'Connected'
    : roomState?.finished ? 'Disconnected'
      : roomState?.players.black ? 'Reconnecting' : 'Waiting';

  return (
    <main className="chess-page" style={{ maxWidth: 1100, margin: '0 auto', padding: '28px 16px' }}>
      <button className="chess-back-button" onClick={onBack}>
        ← Back to Chess
      </button>

      <header style={{ textAlign: 'center', margin: '20px 0 28px' }}>
        <div style={{ fontSize: 38 }}>♟️</div>
        <h1>{tournamentMatch ? 'Tournament Match' : 'Play a Friend'}</h1>
        <p>
          {tournamentMatch
            ? 'Compete in your TechStore Chess tournament fixture.'
            : 'Challenge another TechStore Arcade player in real time.'}
        </p>
        <p>{connected ? '🟢 Connected' : '🔴 Connecting...'}</p>
      </header>

      {!roomState ? (
        <>
        {tournamentMatch ? (
          <section className="chess-panel" style={{ maxWidth: 480, margin: '0 auto', padding: 24, textAlign: 'center' }}>
            <h2>Preparing tournament match</h2>
            <p role="status">{message}</p>
            <p>Your assigned colour: {tournamentMatch.color === 'w' ? 'White' : 'Black'}</p>
          </section>
        ) : (
          <>
        <section className="chess-panel" style={{ maxWidth: 480, margin: '0 auto', padding: 24 }}>
          <h2>Create a game</h2>
          <button onClick={createRoom} disabled={!connected || busy}>
            Create Room
          </button>

          <h2 style={{ marginTop: 28 }}>Join a friend's game</h2>
          <input
            value={joinCode}
            onChange={event => setJoinCode(event.target.value.toUpperCase())}
            placeholder="Enter 6-character room code"
            maxLength={6}
            style={{ padding: 12, width: '100%', marginBottom: 12, boxSizing: 'border-box' }}
          />
          <button onClick={joinRoom} disabled={!connected || busy || joinCode.length !== 6}>
            Join Room
          </button>
          <p role="status">{message}</p>
        </section>

        <section className="chess-panel" style={{ maxWidth: 850, margin: '28px auto', padding: 24 }}>
          {replayMatch && (
            <div className="chess-panel" style={{ marginBottom: 24, padding: 20 }}>
              <h2>♟️ Match Replay</h2>
              <p>
                Against {replayMatch.opponent} ·
                {replayMatch.result === 'win' ? ' You won' :
                 replayMatch.result === 'loss' ? ' You lost' : ' Draw'}
              </p>

              <div className="chess-board" aria-label="Chess replay board">
                {Array.from({ length: 8 }, (_, rowIndex) =>
                  Array.from({ length: 8 }, (_, colIndex) => {
                    const replayIsBlack = replayMatch.yourColor === 'black';
                    const rank = replayIsBlack ? rowIndex + 1 : 8 - rowIndex;
                    const fileIndex = replayIsBlack ? 7 - colIndex : colIndex;
                    const square = `${files[fileIndex]}${rank}` as Square;
                    const piece = replayGame.get(square);
                    const isLight = (fileIndex + rank) % 2 === 1;

                    return (
                      <button
                        key={square}
                        type="button"
                        disabled
                        aria-label={square}
                        className={`chess-square ${isLight ? 'light' : 'dark'}`}
                      >
                        {piece && (
                          <span className={`chess-piece ${piece.color === 'w' ? 'white-piece' : 'black-piece'}`}>
                            {PIECES[piece.color + piece.type]}
                          </span>
                        )}
                        {colIndex === 0 && <small className="chess-rank">{rank}</small>}
                        {rowIndex === 7 && <small className="chess-file">{files[fileIndex]}</small>}
                      </button>
                    );
                  })
                )}
              </div>

              <p style={{ textAlign: 'center', marginTop: 16 }}>
                Move {replayIndex} of {replayMatch.moves?.length || 0}
              </p>
              <div style={{ display: 'flex', justifyContent: 'center', gap: 8 }}>
                <button onClick={() => setReplayIndex(Math.max(0, replayIndex - 1))} disabled={replayIndex <= 0}>
                  Previous Move
                </button>
                <button onClick={() => setReplayIndex(Math.min(replayMatch.moves?.length || 0, replayIndex + 1))} disabled={replayIndex >= (replayMatch.moves?.length || 0)}>
                  Next Move
                </button>
                <button onClick={() => setReplayMatch(null)}>
                  Close Replay
                </button>
              </div>

              <h3 style={{ marginTop: 20 }}>Move list</h3>
              {replayMatch.moves?.length ? (
                <ol style={{ columns: 2, columnGap: 32 }}>
                  {replayMatch.moves.map((move: any, index: number) => (
                    <li key={index}>
                      {move.san || `${move.from}–${move.to}`}
                    </li>
                  ))}
                </ol>
              ) : (
                <p>No move details were saved for this match.</p>
              )}
            </div>
          )}

          <h2>♟️ Your Multiplayer Match History</h2>
          {historyLoading ? (
            <p>Loading match history...</p>
          ) : matchHistory.length === 0 ? (
            <p>No completed multiplayer matches yet. Play a friend to see your results here.</p>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
                <thead>
                  <tr>
                    <th style={{ padding: 12 }}>Opponent</th>
                    <th style={{ padding: 12 }}>Your colour</th>
                    <th style={{ padding: 12 }}>Result</th>
                    <th style={{ padding: 12 }}>Date</th>
                    <th style={{ padding: 12 }}>Replay</th>
                  </tr>
                </thead>
                <tbody>
                  {matchHistory.map(match => (
                    <tr key={match.id}>
                      <td style={{ padding: 12 }}>{match.opponent}</td>
                      <td style={{ padding: 12 }}>{match.yourColor}</td>
                      <td style={{ padding: 12, fontWeight: 700 }}>
                        {match.result === 'win' ? '🏆 Win' : match.result === 'loss' ? 'Loss' : 'Draw'}
                      </td>
                      <td style={{ padding: 12 }}>
                        {new Date(match.completedAt).toLocaleString()}
                      </td>
                      <td style={{ padding: 12 }}>
                        <button
                          type="button"
                          onClick={() => openReplay(match.id)}
                          disabled={replayLoading}
                        >
                          Replay
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
          </>
        )}
        </>
      ) : (
        <div className="chess-layout">
          <section className="chess-main">
            <div className="chess-player-bar">
              <span>
                ♚ {roomState.players.black?.name || 'Waiting for friend'}
                {roomState.players.black && <small> · {blackConnection}</small>}
              </span>
              <strong>{formatClock(roomState.clocks.b)}</strong>
            </div>

            {roomState.players.black ? (
              <div className="chess-board" aria-label="Multiplayer chess board">
                {Array.from({ length: 8 }, (_, rowIndex) =>
                  Array.from({ length: 8 }, (_, colIndex) => {
                    const rank = color === 'b' ? rowIndex + 1 : 8 - rowIndex;
                    const fileIndex = color === 'b' ? 7 - colIndex : colIndex;
                    const square = `${files[fileIndex]}${rank}` as Square;
                    const piece = game.get(square);
                    const isLight = (fileIndex + rank) % 2 === 1;

                    return (
                      <button
                        key={square}
                        type="button"
                        aria-label={square}
                        onClick={() => handleSquareClick(square)}
                        className={`chess-square ${isLight ? 'light' : 'dark'} ${selected === square ? 'selected' : ''}`}
                      >
                        {piece && (
                          <span className={`chess-piece ${piece.color === 'w' ? 'white-piece' : 'black-piece'}`}>
                            {PIECES[piece.color + piece.type]}
                          </span>
                        )}
                        {targets.includes(square) && (
                          <span className={piece ? 'chess-capture-marker' : 'chess-move-marker'} />
                        )}
                        {colIndex === 0 && <small className="chess-rank">{rank}</small>}
                        {rowIndex === 7 && <small className="chess-file">{files[fileIndex]}</small>}
                      </button>
                    );
                  })
                )}
              </div>
            ) : (
              <div className="chess-panel" style={{ padding: 30, textAlign: 'center' }}>
                <h2>Room code: {roomState.code}</h2>
                <p>Share this code with your friend so they can join.</p>
                <button onClick={() => {
                  navigator.clipboard?.writeText(roomState.code);
                  setMessage('Room code copied.');
                }}>
                  Copy Room Code
                </button>
              </div>
            )}

            {pendingPromotion && (
              <section className="chess-promotion-picker" role="group" aria-label="Choose a promotion piece">
                <strong>Your pawn reached the last rank. Promote to:</strong>
                <div className="chess-promotion-options">
                  {PROMOTION_PIECES.map(({ type, name }) => (
                    <button
                      key={type}
                      type="button"
                      onClick={() => completePromotion(type)}
                      aria-label={`Promote to ${name}`}
                    >
                      <span aria-hidden="true">{PIECES[`${color}${type}`]}</span>
                      <span>{name}</span>
                    </button>
                  ))}
                  <button type="button" className="chess-promotion-cancel" onClick={cancelPromotion}>
                    Cancel
                  </button>
                </div>
              </section>
            )}

            <div className="chess-player-bar">
              <span>♔ {roomState.players.white.name}<small> · {whiteConnection}</small></span>
              <strong>{formatClock(roomState.clocks.w)}</strong>
            </div>

            <div className="chess-status" role="status">
              <strong>{roomState.finished ? 'Game over' : roomState.turn === color ? 'Your turn' : 'Opponent’s turn'}</strong>
              <span>{message}</span>
            </div>

            <div className="chess-controls" style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              <button onClick={resign} disabled={roomState.finished || !roomState.players.black}>
                Resign
              </button>

              {!roomState.finished && roomState.players.black && (
                <>
                  {!roomState.drawOffer && (
                    <button onClick={offerDraw}>Offer Draw</button>
                  )}

                  {roomState.drawOffer?.from === color && (
                    <button onClick={cancelDraw}>Cancel Draw Offer</button>
                  )}

                  {roomState.drawOffer && roomState.drawOffer.from !== color && (
                    <>
                      <button onClick={() => respondToDraw(true)}>Accept Draw</button>
                      <button onClick={() => respondToDraw(false)}>Decline Draw</button>
                    </>
                  )}
                </>
              )}

              {roomState.finished && !tournamentMatch && roomState.players.black && (
                <>
                  {!roomState.rematchOffer && (
                    <button onClick={requestRematch}>Request Rematch</button>
                  )}

                  {roomState.rematchOffer?.from === color && (
                    <span>Rematch request sent. Waiting for opponent...</span>
                  )}

                  {roomState.rematchOffer && roomState.rematchOffer.from !== color && (
                    <>
                      <button onClick={() => respondToRematch(true)}>Accept Rematch</button>
                      <button onClick={() => respondToRematch(false)}>Decline Rematch</button>
                    </>
                  )}
                </>
              )}
            </div>
            <p className="chess-help">Select your piece, then choose a highlighted square. Moves are synchronised with your opponent.</p>
          </section>

          <aside className="chess-sidebar">
            <section className="chess-panel">
              <h3>Match details</h3>
              <p><strong>Room:</strong> {roomState.code}</p>
              <p><strong>You:</strong> {playerName} ({color === 'w' ? 'White' : 'Black'})</p>
              <p><strong>Opponent:</strong> {color === 'w' ? roomState.players.black?.name || 'Waiting' : roomState.players.white.name}</p>
              <p><strong>Moves:</strong> {roomState.history.length}</p>
            </section>
            <section className="chess-panel">
              <h3>Move history</h3>
              <div className="chess-move-history">
                {roomState.history.length === 0 ? <p>No moves yet.</p> : (
                  <ol>{roomState.history.map((move, index) => <li key={index}>{move}</li>)}</ol>
                )}
              </div>
            </section>
          </aside>
        </div>
      )}
    </main>
  );
}
