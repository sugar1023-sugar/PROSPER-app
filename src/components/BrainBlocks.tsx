import React, { useEffect, useRef, useState } from 'react';
import { API_BASE_URL } from '../api';

const SIZE = 10;
const EMPTY_BOARD = () => Array.from({ length: SIZE }, () => Array(SIZE).fill(0));

type Cell = { x: number; y: number };
type Shape = { id: number; cells: Cell[] };

const SHAPES: Cell[][] = [
  [{x:0,y:0}],
  [{x:0,y:0},{x:1,y:0}],
  [{x:0,y:0},{x:0,y:1}],
  [{x:0,y:0},{x:1,y:0},{x:2,y:0}],
  [{x:0,y:0},{x:0,y:1},{x:0,y:2}],
  [{x:0,y:0},{x:1,y:0},{x:0,y:1},{x:1,y:1}],
  [{x:0,y:0},{x:1,y:0},{x:2,y:0},{x:1,y:1}],
  [{x:0,y:0},{x:0,y:1},{x:1,y:1},{x:2,y:1}],
  [{x:0,y:0},{x:1,y:0},{x:1,y:1},{x:2,y:1}],
  [{x:0,y:0},{x:1,y:0},{x:2,y:0},{x:0,y:1},{x:1,y:1}]
];

function makeShapes(): Shape[] {
  return Array.from({ length: 3 }, (_, id) => ({
    id,
    cells: SHAPES[Math.floor(Math.random() * SHAPES.length)]
  }));
}

type PlayerProfile = {
  name: string;
  gamesPlayed: number;
  bestScore: number;
  achievements: {
    id: string;
    name: string;
    description: string;
    earned: boolean;
  }[];
};

type LeaderboardEntry = {
  playerName: string;
  bestScore: number;
  gamesPlayed: number;
};

type BrainBlocksProps = {
  playerName: string;
  token: string;
  onBack: () => void;
};

function BrainBlocks({ playerName, token, onBack }: BrainBlocksProps) {
  const [board, setBoard] = useState<number[][]>(EMPTY_BOARD);
  const [shapes, setShapes] = useState<Shape[]>(makeShapes);
  const [selected, setSelected] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const [bestScore, setBestScore] = useState(() =>
    Number(localStorage.getItem(`arcade_brain_blocks_best_${playerName}`) || 0)
  );
  const [gameOver, setGameOver] = useState(false);
  const [started, setStarted] = useState(false);
  const [message, setMessage] = useState('Choose a shape, then tap where you want to place it.');
  const [profile, setProfile] = useState<PlayerProfile | null>(null);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [dataError, setDataError] = useState('');
  const scoreSubmitted = useRef(false);


  useEffect(() => {
    const headers = { Authorization: `Bearer ${token}` };

    Promise.all([
      fetch(`${API_BASE_URL}/api/arcade/profile?game=brain-blocks`, {
        headers
      }),
      fetch(`${API_BASE_URL}/api/arcade/leaderboard?game=brain-blocks`)
    ])
      .then(async ([profileResponse, leaderboardResponse]) => {
        if (!profileResponse.ok || !leaderboardResponse.ok) {
          throw new Error('Could not load Brain Blocks player data.');
        }

        const profileData = await profileResponse.json();
        const leaderboardData = await leaderboardResponse.json();

        setProfile(profileData.player);
        setLeaderboard(leaderboardData.leaderboard || []);
      })
      .catch(error => {
        console.error('Brain Blocks data loading failed:', error);
        setDataError('Player statistics are temporarily unavailable.');
      });
  }, [token]);

  const startGame = () => {
    scoreSubmitted.current = false;
    setBoard(EMPTY_BOARD());
    setShapes(makeShapes());
    setSelected(null);
    setScore(0);
    setGameOver(false);
    setStarted(true);
    setMessage('Choose a shape, then tap the board to place it.');
  };

  const canPlace = (grid: number[][], cells: Cell[], x: number, y: number) =>
    cells.every(cell => {
      const px = x + cell.x;
      const py = y + cell.y;
      return px >= 0 && px < SIZE && py >= 0 && py < SIZE && grid[py][px] === 0;
    });

  const placeShape = (x: number, y: number) => {
    if (!started || gameOver || selected === null) return;

    const shape = shapes.find(item => item.id === selected);
    if (!shape) return;

    if (!canPlace(board, shape.cells, x, y)) {
      setMessage('That shape does not fit there. Try another position.');
      return;
    }

    const next = board.map(row => [...row]);
    shape.cells.forEach(cell => {
      next[y + cell.y][x + cell.x] = 1;
    });

    const fullRows = next.map((row, index) =>
      row.every(Boolean) ? index : -1
    ).filter(index => index !== -1);

    const fullColumns = Array.from({ length: SIZE }, (_, col) =>
      next.every(row => row[col] === 1) ? col : -1
    ).filter(col => col !== -1);

    fullRows.forEach(row => next[row].fill(0));
    fullColumns.forEach(col => next.forEach(row => { row[col] = 0; }));

    const gained = shape.cells.length * 10 +
      (fullRows.length + fullColumns.length) * 100;

    const nextScore = score + gained;
    setBoard(next);
    setScore(nextScore);
    setBestScore(previous => {
      const best = Math.max(previous, nextScore);
      localStorage.setItem(`arcade_brain_blocks_best_${playerName}`, String(best));
      return best;
    });

    const remaining = shapes.filter(item => item.id !== selected);
    setSelected(null);

    if (remaining.length === 0) {
      const nextShapes = makeShapes();
      setShapes(nextShapes);
      const possible = nextShapes.some(item =>
        next.some((row, rowIndex) =>
          row.some((_, colIndex) =>
            canPlace(next, item.cells, colIndex, rowIndex)
          )
        )
      );
      if (!possible) setGameOver(true);
    } else {
      setShapes(remaining);
      const possible = remaining.some(item =>
        next.some((row, rowIndex) =>
          row.some((_, colIndex) =>
            canPlace(next, item.cells, colIndex, rowIndex)
          )
        )
      );
      if (!possible) setGameOver(true);
    }

    setMessage(
      fullRows.length + fullColumns.length > 0
        ? `Excellent! You cleared ${fullRows.length + fullColumns.length} line(s).`
        : 'Nice move! Keep building.'
    );
  };

  useEffect(() => {
    if (!gameOver || !started || scoreSubmitted.current) return;

    scoreSubmitted.current = true;

    fetch(`${API_BASE_URL}/api/arcade/scores`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify({ game: 'brain-blocks', score })
    })
      .then(response => {
        if (!response.ok) throw new Error('Could not save Brain Blocks score.');
        return response.json();
      })
      .catch(error => console.error('Brain Blocks score save failed:', error));
  }, [gameOver, started, score, token]);

  return (
    <main className="brain-blocks-page">
      <div className="brain-blocks-header">
        <button onClick={onBack}>← Back to Arcade</button>
        <h1>🧩 Brain Blocks</h1>
        <span>Player: {playerName}</span>
      </div>

      <div className="brain-blocks-scoreboard">
        <div><span>SCORE</span><strong>{score}</strong></div>
        <div><span>PERSONAL BEST</span><strong>{bestScore}</strong></div>
      </div>

      <p className="brain-blocks-message">{message}</p>

      <div className="brain-blocks-board" role="grid" aria-label="Brain Blocks puzzle board">
        {board.map((row, y) =>
          row.map((filled, x) => (
            <button
              key={`${x}-${y}`}
              className={`brain-blocks-cell ${filled ? 'filled' : ''}`}
              onClick={() => placeShape(x, y)}
              aria-label={`Row ${y + 1}, column ${x + 1}`}
            />
          ))
        )}
      </div>

      <h2 className="brain-blocks-shapes-title">YOUR BLOCKS</h2>
      <div className="brain-blocks-shapes">
        {shapes.map(shape => (
          <button
            key={shape.id}
            className={`brain-blocks-shape ${selected === shape.id ? 'selected' : ''}`}
            onClick={() => setSelected(shape.id)}
            disabled={!started || gameOver}
            aria-label="Select block shape"
          >
            {Array.from({ length: 9 }, (_, index) => (
              <span key={index} className={
                shape.cells.some(cell => cell.x === index % 3 && cell.y === Math.floor(index / 3))
                  ? 'shape-cell active'
                  : 'shape-cell'
              } />
            ))}
          </button>
        ))}
      </div>

      {!started || gameOver ? (
        <div className="brain-blocks-overlay">
          <h2>{gameOver ? 'No More Moves!' : 'Ready to Think?'}</h2>
          <p>{gameOver ? `Game over! You scored ${score} points.` : 'Place blocks, complete rows and columns, and beat your best score.'}</p>
          <button onClick={startGame}>{gameOver ? 'Play Again' : 'Start Game'}</button>
        </div>
      ) : (
        <button className="brain-blocks-reset" onClick={startGame}>Restart Game</button>
      )}

      <p className="brain-blocks-help">
        Select one of your blocks, then tap a starting cell on the board.
        Complete full rows or columns to clear them and earn bonus points.
      </p>

      <section className="brain-blocks-records">
        <h2>YOUR PLAYER RECORD</h2>
        {profile ? (
          <div className="brain-blocks-record-grid">
            <div><span>GAMES PLAYED</span><strong>{profile.gamesPlayed}</strong></div>
            <div><span>ONLINE BEST</span><strong>{profile.bestScore}</strong></div>
          </div>
        ) : <p>Loading your player record...</p>}

        <h2>ACHIEVEMENTS</h2>
        {profile?.achievements.map(achievement => (
          <div className="brain-blocks-achievement" key={achievement.id}>
            <span>{achievement.earned ? '🏆' : '🔒'}</span>
            <div>
              <strong>{achievement.name}</strong>
              <p>{achievement.description}</p>
            </div>
            <span>{achievement.earned ? 'Earned' : 'Locked'}</span>
          </div>
        ))}

        <h2>BRAIN BLOCKS LEADERBOARD</h2>
        {leaderboard.length > 0 ? (
          <div className="brain-blocks-leaderboard">
            {leaderboard.slice(0, 10).map((entry, index) => (
              <div className="brain-blocks-leader-row" key={`${entry.playerName}-${index}`}>
                <strong>#{index + 1}</strong>
                <span>{entry.playerName}</span>
                <strong>{entry.bestScore} pts</strong>
                <small>{entry.gamesPlayed} games</small>
              </div>
            ))}
          </div>
        ) : <p>No Brain Blocks scores yet. Be the first to play!</p>}

        {dataError && <p>{dataError}</p>}
      </section>
    </main>
  );
}

export default BrainBlocks;
