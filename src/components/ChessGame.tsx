import React from 'react';
import { API_BASE_URL } from '../api';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Chess, type Square, type Move } from 'chess.js';

interface ChessGameProps {
  playerName: string;
  token: string;
  onBack: () => void;
}

const PIECES: Record<string, string> = {
  wk: '♔', wq: '♕', wr: '♖', wb: '♗', wn: '♘', wp: '♙',
  bk: '♚', bq: '♛', br: '♜', bb: '♝', bn: '♞', bp: '♟'
};

const VALUES: Record<string, number> = {
  p: 10, n: 30, b: 32, r: 50, q: 90, k: 900
};

const PROMOTION_PIECES = [
  { type: 'q', name: 'Queen' },
  { type: 'r', name: 'Rook' },
  { type: 'b', name: 'Bishop' },
  { type: 'n', name: 'Knight' }
] as const;

function evaluatePosition(game: Chess): number {
  if (game.isCheckmate()) {
    return game.turn() === 'b' ? 10000 : -10000;
  }

  let score = 0;

  for (const row of game.board()) {
    for (const piece of row) {
      if (piece) {
        const value = VALUES[piece.type] || 0;
        score += piece.color === 'b' ? value : -value;
      }
    }
  }

  return score;
}

function minimax(game: Chess, depth: number, alpha: number, beta: number): number {
  if (depth === 0 || game.isGameOver()) return evaluatePosition(game);

  const moves = game.moves({ verbose: true });

  if (game.turn() === 'b') {
    let best = -Infinity;
    for (const move of moves) {
      game.move(move);
      best = Math.max(best, minimax(game, depth - 1, alpha, beta));
      game.undo();
      alpha = Math.max(alpha, best);
      if (beta <= alpha) break;
    }
    return best;
  }

  let best = Infinity;
  for (const move of moves) {
    game.move(move);
    best = Math.min(best, minimax(game, depth - 1, alpha, beta));
    game.undo();
    beta = Math.min(beta, best);
    if (beta <= alpha) break;
  }
  return best;
}

function chooseComputerMove(
  game: Chess,
  difficulty: 'easy' | 'medium' | 'hard'
): Move | null {
  const moves = game.moves({ verbose: true });
  if (!moves.length) return null;

  if (difficulty === 'easy') {
    return moves[Math.floor(Math.random() * moves.length)] || null;
  }

  let bestScore = -Infinity;
  let bestMoves: Move[] = [];

  for (const move of moves) {
    game.move(move);
    let score: number;

    if (difficulty === 'hard') {
      score = minimax(game, 2, -Infinity, Infinity);
    } else {
      score = evaluatePosition(game);

      if (!game.isGameOver()) {
        const replies = game.moves({ verbose: true });
        let worstReply = Infinity;

        for (const reply of replies) {
          game.move(reply);
          worstReply = Math.min(worstReply, evaluatePosition(game));
          game.undo();
        }

        if (replies.length) score = worstReply;
      }
    }

    game.undo();

    if (score > bestScore) {
      bestScore = score;
      bestMoves = [move];
    } else if (score === bestScore) {
      bestMoves.push(move);
    }
  }

  return bestMoves[Math.floor(Math.random() * bestMoves.length)] || null;
}

export default function ChessGame({
  playerName,
  token,
  onBack
}: ChessGameProps) {
  const gameRef = useRef(new Chess());
  const submittedRef = useRef(false);
  const clockRef = useRef({ white: 600, black: 600 });
  const clockHistoryRef = useRef<Array<{ white: number; black: number }>>([]);

  const [fen, setFen] = useState(gameRef.current.fen());
  const [selected, setSelected] = useState<Square | null>(null);
  const [legalTargets, setLegalTargets] = useState<Square[]>([]);
  const [pendingPromotion, setPendingPromotion] = useState<{ from: Square; to: Square } | null>(null);
  const [history, setHistory] = useState<Move[]>([]);
  const [thinking, setThinking] = useState(false);
  const [difficulty, setDifficulty] = useState<'easy' | 'medium' | 'hard'>('medium');
  const [message, setMessage] = useState('Your turn — you are White.');
  const [leaderboard, setLeaderboard] = useState<any[]>([]);
  const [profile, setProfile] = useState<any>(null);
  const [whiteTime, setWhiteTime] = useState(600);
  const [blackTime, setBlackTime] = useState(600);
  const [timedOut, setTimedOut] = useState<'white' | 'black' | null>(null);

  const game = gameRef.current;
  const board = game.board();
  const finished = game.isGameOver() || timedOut !== null;

  const refreshBoard = useCallback(() => {
    setFen(gameRef.current.fen());
    setHistory(gameRef.current.history({ verbose: true }));
    setSelected(null);
    setLegalTargets([]);
  }, []);

  const loadArcadeData = useCallback(async () => {
    try {
      const headers = { Authorization: `Bearer ${token}` };

      const [profileResponse, leaderboardResponse] = await Promise.all([
        fetch(`${API_BASE_URL}/api/arcade/profile?game=chess`, { headers }),
        fetch(`${API_BASE_URL}/api/arcade/leaderboard?game=chess`)
      ]);

      if (profileResponse.ok) {
        setProfile(await profileResponse.json());
      }

      if (leaderboardResponse.ok) {
        const data = await leaderboardResponse.json();
        setLeaderboard(data.leaderboard || []);
      }
    } catch {
      // The chess game remains playable if the API is temporarily unavailable.
    }
  }, [token]);

  useEffect(() => {
    if (finished) return;

    const interval = window.setInterval(() => {
      if (gameRef.current.turn() === 'w') {
        const next = Math.max(0, clockRef.current.white - 1);
        clockRef.current.white = next;
        setWhiteTime(next);
      } else {
        const next = Math.max(0, clockRef.current.black - 1);
        clockRef.current.black = next;
        setBlackTime(next);
      }
    }, 1000);

    return () => window.clearInterval(interval);
  }, [fen, finished]);

  useEffect(() => {
    if (game.isGameOver() || timedOut !== null) return;

    if (whiteTime === 0) setTimedOut('white');
    else if (blackTime === 0) setTimedOut('black');
  }, [whiteTime, blackTime, game, timedOut]);

  useEffect(() => {
    loadArcadeData();
  }, [loadArcadeData]);

  useEffect(() => {
    if (!finished || submittedRef.current) return;

    submittedRef.current = true;

    const score = timedOut
      ? timedOut === 'black' ? 100 : 0
      : game.isCheckmate()
        ? game.turn() === 'b' ? 100 : 0
        : 50;

    setMessage(
      timedOut
        ? timedOut === 'white'
          ? 'Time is up! The computer won.'
          : 'Time is up! You won!'
        : game.isCheckmate()
          ? game.turn() === 'b'
            ? 'Checkmate! You won!'
            : 'Checkmate! The computer won.'
          : 'The game ended in a draw.'
    );

    fetch(`${API_BASE_URL}/api/arcade/scores`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify({ game: 'chess', score })
    })
      .then(response => {
        if (response.ok) loadArcadeData();
      })
      .catch(() => {
        setMessage('Game finished. Score could not be saved — check your connection.');
      });
  }, [finished, fen, token, game, loadArcadeData, timedOut]);

  useEffect(() => {
    if (game.turn() !== 'b' || finished) return;

    setThinking(true);
    setMessage('Computer is thinking...');

    const timer = window.setTimeout(() => {
      const computerMove = chooseComputerMove(gameRef.current, difficulty);

      if (computerMove) {
        gameRef.current.move(computerMove);
        refreshBoard();
      }

      setThinking(false);
    }, 650);

    return () => window.clearTimeout(timer);
  }, [fen, finished, game, refreshBoard, difficulty]);

  function handleSquareClick(square: Square) {
    if (thinking || finished || pendingPromotion || game.turn() !== 'w') return;

    const piece = game.get(square);

    if (selected && legalTargets.includes(square)) {
      const isPromotion = game.moves({ square: selected, verbose: true })
        .some(move => move.to === square && move.isPromotion());

      if (isPromotion) {
        setPendingPromotion({ from: selected, to: square });
        setMessage('Choose a piece for your pawn promotion.');
        return;
      }

      try {
        clockHistoryRef.current.push({ ...clockRef.current });
        game.move({
          from: selected,
          to: square
        });

        refreshBoard();
        setMessage('Move played.');
      } catch {
        setMessage('That move is not legal.');
      }
      return;
    }

    if (piece?.color === 'w') {
      const moves = game.moves({ square, verbose: true });
      setSelected(square);
      setLegalTargets(moves.map(move => move.to));
      setMessage(moves.length ? 'Choose a highlighted square.' : 'That piece has no legal moves.');
    } else {
      setSelected(null);
      setLegalTargets([]);
    }
  }

  function completePromotion(promotion: typeof PROMOTION_PIECES[number]['type']) {
    if (!pendingPromotion) return;

    try {
      clockHistoryRef.current.push({ ...clockRef.current });
      game.move({ ...pendingPromotion, promotion });
      setPendingPromotion(null);
      refreshBoard();
      setMessage('Move played.');
    } catch {
      setPendingPromotion(null);
      setMessage('That promotion is not legal.');
    }
  }

  function cancelPromotion() {
    setPendingPromotion(null);
    setSelected(null);
    setLegalTargets([]);
    setMessage('Promotion cancelled. Select a move to try again.');
  }

  function restartGame() {
    gameRef.current = new Chess();
    submittedRef.current = false;
    clockHistoryRef.current = [];
    setPendingPromotion(null);
    clockRef.current = { white: 600, black: 600 };
    setWhiteTime(600);
    setBlackTime(600);
    setTimedOut(null);
    setThinking(false);
    setMessage('New game — you are White.');
    refreshBoard();
  }

  function undoMove() {
    if (thinking || history.length === 0) return;

    // Undo the computer's move and the player's previous move.
    game.undo();

    if (game.turn() === 'b' && game.history().length > 0) {
      game.undo();
    }

    const previousClock = clockHistoryRef.current.pop();
    if (previousClock) {
      clockRef.current = { ...previousClock };
      setWhiteTime(previousClock.white);
      setBlackTime(previousClock.black);
    }

    setTimedOut(null);
    submittedRef.current = false;
    setMessage('Previous turn undone.');
    refreshBoard();
  }

  const formatClock = (seconds: number) =>
    `${Math.floor(seconds / 60).toString().padStart(2, '0')}:${(seconds % 60).toString().padStart(2, '0')}`;

  const status = timedOut
    ? timedOut === 'white' ? 'Time up — computer won!' : 'Time up — you won!'
    : finished
    ? game.isCheckmate()
      ? game.turn() === 'b' ? 'You won!' : 'Computer won!'
      : 'Draw'
    : game.isCheck()
      ? 'Check!'
      : thinking
        ? 'Computer thinking...'
        : 'Your turn';

  return (
    <main className="chess-page" style={{
      maxWidth: 1100,
      margin: '0 auto',
      padding: '28px 16px',
      color: 'var(--text-color, #172033)'
    }}>
      <button onClick={onBack} className="chess-back-button">
        ← Back to TechStore Arcade
      </button>

      <header style={{ textAlign: 'center', margin: '20px 0 28px' }}>
        <div style={{ fontSize: 38 }}>♟️</div>
        <h1>TechStore Chess</h1>
        <p>Challenge the computer and sharpen your strategy.</p>
      </header>

      <div className="chess-layout">
        <section className="chess-main">
          <div className="chess-player-bar">
            <span>♚ Computer</span>
            <strong style={{ fontVariantNumeric: 'tabular-nums', fontSize: 20 }}>
              {formatClock(blackTime)}
            </strong>
          </div>

          <div className="chess-board" aria-label="Chess board">
            {board.map((row, rowIndex) =>
              row.map((piece, colIndex) => {
                const square = `${'abcdefgh'[colIndex]}${8 - rowIndex}` as Square;
                const isLight = (rowIndex + colIndex) % 2 === 1;
                const isSelected = selected === square;
                const isTarget = legalTargets.includes(square);

                return (
                  <button
                    key={square}
                    type="button"
                    aria-label={`${square}${piece ? ` ${piece.color === 'w' ? 'white' : 'black'} ${piece.type}` : ''}`}
                    onClick={() => handleSquareClick(square)}
                    className={`chess-square ${isLight ? 'light' : 'dark'} ${isSelected ? 'selected' : ''}`}
                  >
                    {piece && (
                      <span className={`chess-piece ${piece.color === 'w' ? 'white-piece' : 'black-piece'}`}>
                        {PIECES[piece.color + piece.type]}
                      </span>
                    )}
                    {isTarget && (
                      <span className={piece ? 'chess-capture-marker' : 'chess-move-marker'} />
                    )}
                    {colIndex === 0 && (
                      <small className="chess-rank">{8 - rowIndex}</small>
                    )}
                    {rowIndex === 7 && (
                      <small className="chess-file">{'abcdefgh'[colIndex]}</small>
                    )}
                  </button>
                );
              })
            )}
          </div>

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
                    <span aria-hidden="true">{PIECES[`w${type}`]}</span>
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
            <span>♔ {playerName}</span>
            <strong style={{ fontVariantNumeric: 'tabular-nums', fontSize: 20 }}>
              {formatClock(whiteTime)}
            </strong>
          </div>

          <div className="chess-status" role="status">
            <strong>{status}</strong>
            <span>{message}</span>
          </div>

          <div className="chess-difficulty" style={{ display: 'flex', alignItems: 'center', gap: 10, margin: '14px 0' }}>
            <label htmlFor="chess-difficulty-select"><strong>Computer difficulty:</strong></label>
            <select
              id="chess-difficulty-select"
              value={difficulty}
              onChange={event => setDifficulty(event.target.value as 'easy' | 'medium' | 'hard')}
              disabled={thinking}
              style={{ padding: '9px 12px', borderRadius: 7, border: '1px solid #cbd5e1', background: '#fff' }}
            >
              <option value="easy">Easy</option>
              <option value="medium">Medium</option>
              <option value="hard">Hard</option>
            </select>
          </div>

          <div className="chess-controls">
            <button onClick={undoMove} disabled={!history.length || thinking}>
              ↶ Undo turn
            </button>
            <button onClick={restartGame}>
              ↻ New game
            </button>
          </div>

          <p className="chess-help">
            Select one of your white pieces, then choose a highlighted square.
            When a pawn reaches the last rank, choose a queen, rook, bishop, or knight.
          </p>
        </section>

        <aside className="chess-sidebar">
          <section className="chess-panel">
            <h3>Match details</h3>
            <p><strong>Player:</strong> {playerName}</p>
            <p><strong>Opponent:</strong> Computer</p>
            <p><strong>Moves played:</strong> {history.length}</p>
            <p><strong>Position:</strong> {status}</p>
          </section>

          <section className="chess-panel">
            <h3>Move history</h3>
            <div className="chess-move-history">
              {history.length === 0 && <p>No moves yet. Make the first move!</p>}
              {Array.from({ length: Math.ceil(history.length / 2) }, (_, index) => (
                <div className="chess-move-row" key={index}>
                  <span>{index + 1}.</span>
                  <span>{history[index * 2]?.san || ''}</span>
                  <span>{history[index * 2 + 1]?.san || ''}</span>
                </div>
              ))}
            </div>
          </section>

          <section className="chess-panel">
            <h3>Your chess record</h3>
            <p>Games played: {profile?.player?.gamesPlayed ?? '—'}</p>
            <p>Best score: {profile?.player?.bestScore ?? '—'}</p>
            <p>Chess victories: {profile?.player?.achievements?.find((a: any) => a.id === 'first-victory')?.earned ? 'First victory unlocked' : 'Keep playing!'}</p>
          </section>

          <section className="chess-panel chess-achievements">
            <h3>Chess achievements</h3>
            <p className="chess-achievement-intro">
              Complete challenges and become a Chess Champion!
            </p>
            {(profile?.player?.achievements || []).map((achievement: any) => (
              <div
                className={`chess-achievement ${achievement.earned ? 'earned' : 'locked'}`}
                key={achievement.id}
              >
                <div className="chess-achievement-icon">
                  {achievement.earned ? '🏆' : '🔒'}
                </div>
                <div className="chess-achievement-info">
                  <strong>{achievement.name}</strong>
                  <p>{achievement.description}</p>
                  <span>{achievement.earned ? 'UNLOCKED' : 'NOT YET UNLOCKED'}</span>
                  <div className="chess-achievement-progress">
                    <div
                      className="chess-achievement-progress-fill"
                      style={{
                        width: `${achievement.target ? (achievement.progress / achievement.target) * 100 : 0}%`
                      }}
                    />
                  </div>
                  <small>
                    {achievement.progress ?? 0}/{achievement.target ?? 1} completed
                  </small>
                </div>
              </div>
            ))}
            {(!profile?.player?.achievements || profile.player.achievements.length === 0) && (
              <p>Play a chess game to start earning achievements.</p>
            )}
          </section>

          <section className="chess-panel">
            <h3>Chess leaderboard</h3>
            {leaderboard.length === 0 ? (
              <p>Play a game to get on the leaderboard.</p>
            ) : leaderboard.slice(0, 5).map((player, index) => (
              <div className="chess-leader-row" key={player.user_id || index}>
                <span>{index + 1}. {player.name || player.playerName || 'Player'}</span>
                <strong>{player.bestScore ?? player.score ?? 0}</strong>
              </div>
            ))}
          </section>
        </aside>
      </div>
    </main>
  );
}
