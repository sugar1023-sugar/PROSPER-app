import React, { useCallback, useEffect, useRef, useState } from 'react';
import { API_BASE_URL } from '../api';

type Point = { x: number; y: number };
type Direction = 'UP' | 'DOWN' | 'LEFT' | 'RIGHT';

const GRID = 20;
const START: Point[] = [
  { x: 8, y: 10 },
  { x: 7, y: 10 },
  { x: 6, y: 10 }
];

function randomFood(snake: Point[]): Point {
  let point: Point;
  do {
    point = {
      x: Math.floor(Math.random() * GRID),
      y: Math.floor(Math.random() * GRID)
    };
  } while (snake.some(part => part.x === point.x && part.y === point.y));
  return point;
}

type SnakeGameProps = {
  playerName: string;
  token: string;
  onBack: () => void;
};

function SnakeGame({ playerName, token, onBack }: SnakeGameProps) {
  const [snake, setSnake] = useState<Point[]>(START);
  const [food, setFood] = useState<Point>(() => randomFood(START));
  const [direction, setDirection] = useState<Direction>('RIGHT');
  const [score, setScore] = useState(0);
  const [bestScore, setBestScore] = useState(() => {
    return Number(localStorage.getItem(`arcade_snake_best_${playerName}`) || 0);
  });
  const [playing, setPlaying] = useState(false);
  const [gameOver, setGameOver] = useState(false);
  const directionRef = useRef<Direction>('RIGHT');
  const scoreSavedRef = useRef(false);

  const changeDirection = useCallback((next: Direction) => {
    const current = directionRef.current;
    const opposite =
      (current === 'UP' && next === 'DOWN') ||
      (current === 'DOWN' && next === 'UP') ||
      (current === 'LEFT' && next === 'RIGHT') ||
      (current === 'RIGHT' && next === 'LEFT');

    if (!opposite) {
      directionRef.current = next;
      setDirection(next);
    }
  }, []);

  const startGame = () => {
    setSnake(START);
    setFood(randomFood(START));
    setScore(0);
    setDirection('RIGHT');
    directionRef.current = 'RIGHT';
    setGameOver(false);
    scoreSavedRef.current = false;
    setPlaying(true);
  };

  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      const keys: Record<string, Direction> = {
        ArrowUp: 'UP', w: 'UP', W: 'UP',
        ArrowDown: 'DOWN', s: 'DOWN', S: 'DOWN',
        ArrowLeft: 'LEFT', a: 'LEFT', A: 'LEFT',
        ArrowRight: 'RIGHT', d: 'RIGHT', D: 'RIGHT'
      };
      const next = keys[event.key];
      if (next) {
        event.preventDefault();
        changeDirection(next);
      }
    };

    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [changeDirection]);

  useEffect(() => {
    if (!playing) return;

    const timer = window.setInterval(() => {
      setSnake(current => {
        const head = { ...current[0] };

        if (directionRef.current === 'UP') head.y -= 1;
        if (directionRef.current === 'DOWN') head.y += 1;
        if (directionRef.current === 'LEFT') head.x -= 1;
        if (directionRef.current === 'RIGHT') head.x += 1;

        const eating = head.x === food.x && head.y === food.y;
        const body = eating ? current : current.slice(0, -1);

        if (
          head.x < 0 || head.x >= GRID ||
          head.y < 0 || head.y >= GRID ||
          body.some(part => part.x === head.x && part.y === head.y)
        ) {
          setPlaying(false);
          setGameOver(true);
          return current;
        }

        const nextSnake = [head, ...current];
        if (!eating) nextSnake.pop();

        if (eating) {
          setScore(value => {
            const nextScore = value + 10;
            setBestScore(previous => {
              const best = Math.max(previous, nextScore);
              localStorage.setItem(`arcade_snake_best_${playerName}`, String(best));
              return best;
            });
            return nextScore;
          });
          setFood(randomFood(nextSnake));
        }

        return nextSnake;
      });
    }, 140);

    return () => window.clearInterval(timer);
  }, [playing, food, playerName]);

  useEffect(() => {
    if (!gameOver || scoreSavedRef.current) return;

    scoreSavedRef.current = true;

    fetch(`${API_BASE_URL}/api/arcade/scores`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify({ game: 'snake', score })
    })
      .then(response => {
        if (!response.ok) throw new Error('Could not save arcade score.');
        return response.json();
      })
      .then(data => console.log(data.message))
      .catch(error => console.error('Arcade score save failed:', error));
  }, [gameOver, score, token]);

  return (
    <main className="snake-page">
      <div className="snake-header">
        <button onClick={onBack}>← Back to Arcade</button>
        <h1>🐍 Snake Challenge</h1>
        <span>Player: {playerName}</span>
      </div>

      <div className="snake-scoreboard">
        <div><span>SCORE</span><strong>{score}</strong></div>
        <div><span>PERSONAL BEST</span><strong>{bestScore}</strong></div>
      </div>

      <div className="snake-board" role="img" aria-label="Snake game board">
        {Array.from({ length: GRID * GRID }, (_, index) => {
          const x = index % GRID;
          const y = Math.floor(index / GRID);
          const isHead = snake[0]?.x === x && snake[0]?.y === y;
          const isBody = snake.some((part, i) => i > 0 && part.x === x && part.y === y);
          const isFood = food.x === x && food.y === y;
          return (
            <div
              key={index}
              className={[
                'snake-cell',
                isHead ? 'snake-head' : '',
                isBody ? 'snake-body' : '',
                isFood ? 'snake-food' : ''
              ].join(' ')}
            />
          );
        })}
      </div>

      {!playing && (
        <div className="snake-message">
          <h2>{gameOver ? 'Game Over!' : 'Ready to Play?'}</h2>
          <p>{gameOver ? `You scored ${score} points.` : 'Collect the food and avoid the walls and your tail.'}</p>
          <button onClick={startGame}>{gameOver ? 'Play Again' : 'Start Game'}</button>
        </div>
      )}

      <div className="snake-controls">
        <button onClick={() => changeDirection('UP')}>↑</button>
        <div>
          <button onClick={() => changeDirection('LEFT')}>←</button>
          <button onClick={() => changeDirection('DOWN')}>↓</button>
          <button onClick={() => changeDirection('RIGHT')}>→</button>
        </div>
      </div>

      <p className="snake-help">Use arrow keys or WASD on your keyboard, or the buttons above.</p>
    </main>
  );
}

export default SnakeGame;
