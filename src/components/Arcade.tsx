import React, { useEffect, useState } from 'react';
import { API_BASE_URL } from '../api';

type ArcadeProps = {
  userName: string;
  token: string;
  isLoggedIn: boolean;
  onBack: () => void;
  onPlaySnake: () => void;
  onPlayBrainBlocks: () => void;
  onPlayChess: () => void;
  onLoginRequired: () => void;
};

type LeaderboardEntry = {
  playerId: string;
  playerName: string;
  bestScore: number;
  gamesPlayed: number;
};

function Arcade({
  userName,
  token,
  isLoggedIn,
  onBack,
  onPlaySnake,
  onPlayBrainBlocks,
  onPlayChess,
  onLoginRequired
}: ArcadeProps) {
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [leaderboardLoading, setLeaderboardLoading] = useState(true);
  const [leaderboardError, setLeaderboardError] = useState('');
  const [profile, setProfile] = useState<{
    gamesPlayed: number;
    bestScore: number;
    achievements: {
      id: string;
      name: string;
      description: string;
      earned: boolean;
    }[];
  } | null>(null);
  const [profileLoading, setProfileLoading] = useState(false);

  useEffect(() => {
    fetch(`${API_BASE_URL}/api/arcade/leaderboard`)
      .then(response => {
        if (!response.ok) throw new Error('Could not load leaderboard.');
        return response.json();
      })
      .then(data => {
        setLeaderboard(data.leaderboard || []);
        setLeaderboardError('');
      })
      .catch(() => setLeaderboardError('Leaderboard is temporarily unavailable.'))
      .finally(() => setLeaderboardLoading(false));
  }, []);

  useEffect(() => {
    if (!isLoggedIn || !token) {
      setProfile(null);
      return;
    }

    setProfileLoading(true);

    fetch(`${API_BASE_URL}/api/arcade/profile`, {
      headers: {
        Authorization: `Bearer ${token}`
      }
    })
      .then(response => {
        if (!response.ok) throw new Error('Could not load player profile.');
        return response.json();
      })
      .then(data => setProfile(data.player))
      .catch(error => {
        console.error('Player profile loading failed:', error);
        setProfile(null);
      })
      .finally(() => setProfileLoading(false));
  }, [isLoggedIn, token]);

  const handlePlay = () => {
    if (!isLoggedIn) {
      onLoginRequired();
      return;
    }
    onPlaySnake();
  };

  const handlePlayBrainBlocks = () => {
    if (!isLoggedIn) {
      onLoginRequired();
      return;
    }
    onPlayBrainBlocks();
  };

  const handlePlayChess = () => {
    if (!isLoggedIn) {
      onLoginRequired();
      return;
    }
    onPlayChess();
  };

  return (
    <main className="arcade-page">
      <div className="arcade-topbar">
        <button className="arcade-back-btn" onClick={onBack}>
          ← Back to TechStore
        </button>
        <span className="arcade-brand">TECHSTORE <strong>ARCADE</strong></span>
        <span className="arcade-player">
          {isLoggedIn ? `Player: ${userName}` : 'Guest Player'}
        </span>
      </div>

      <section className="arcade-hero">
        <div className="arcade-hero-content">
          <span className="arcade-eyebrow">THE GAMING ZONE</span>
          <h1>PLAY. COMPETE. <span>LEVEL UP.</span></h1>
          <p>
            Welcome to TechStore Arcade. Discover games, challenge yourself,
            earn achievements and climb the leaderboard.
          </p>
          <button className="arcade-primary-btn" onClick={handlePlay}>
            Explore Games →
          </button>
          <div className="arcade-hero-note">
            Free games for registered TechStore customers
          </div>
        </div>
        <div className="arcade-hero-art" aria-label="Gaming controller">
          <div className="arcade-glow"></div>
          <div className="arcade-controller">🎮</div>
          <span className="arcade-floating arcade-floating-one">LEVEL UP</span>
          <span className="arcade-floating arcade-floating-two">PLAYER 01</span>
        </div>
      </section>

      <section className="arcade-stats">
        <div><strong>FREE</strong><span>Games to enjoy</span></div>
        <div><strong>24/7</strong><span>Play anytime</span></div>
        <div><strong>YOUR</strong><span>Personal progress</span></div>
        <div><strong>TOP</strong><span>Leaderboard challenges</span></div>
      </section>

      <section className="arcade-section">
        <div className="arcade-section-heading">
          <div>
            <span className="arcade-eyebrow">PICK YOUR CHALLENGE</span>
            <h2>Featured Games</h2>
          </div>
          <span className="arcade-section-tag">MORE GAMES COMING SOON</span>
        </div>

        <div className="arcade-game-grid">
          <article className="arcade-game-card arcade-snake-card">
            <div className="arcade-game-art">🐍</div>
            <div className="arcade-game-info">
              <span className="arcade-game-category">ARCADE CLASSIC</span>
              <h3>Snake</h3>
              <p>Collect food, grow longer and beat your highest score.</p>
              <button onClick={handlePlay}>Play Now →</button>
            </div>
          </article>

          <article className="arcade-game-card arcade-coming-card">
            <div className="arcade-game-art">🧩</div>
            <div className="arcade-game-info">
              <span className="arcade-game-category">PUZZLE</span>
              <h3>Brain Blocks</h3>
              <p>Put your thinking skills to the test.</p>
              <button onClick={handlePlayBrainBlocks}>Play Now →</button>
            </div>
          </article>

          <article className="arcade-game-card arcade-coming-card">
            <div className="arcade-game-art">♟️</div>
            <div className="arcade-game-info">
              <span className="arcade-game-category">STRATEGY</span>
              <h3>TechStore Chess</h3>
              <p>Challenge the computer, sharpen your strategy and earn points.</p>
              <button onClick={handlePlayChess}>Play Now →</button>
            </div>
          </article>

          <article className="arcade-game-card arcade-coming-card">
            <div className="arcade-game-art">🚀</div>
            <div className="arcade-game-info">
              <span className="arcade-game-category">ACTION</span>
              <h3>Space Runner</h3>
              <p>Dodge obstacles and chase a new high score.</p>
              <button disabled>Coming Soon</button>
            </div>
          </article>
        </div>
      </section>

      <section className="arcade-section arcade-leaderboard-section">
        <div className="arcade-section-heading">
          <div>
            <span className="arcade-eyebrow">THE BEST OF THE BEST</span>
            <h2>Snake Leaderboard</h2>
          </div>
          <span className="arcade-section-tag">TOP PLAYERS</span>
        </div>

        <div className="arcade-leaderboard">
          {leaderboardLoading ? (
            <p className="arcade-leaderboard-message">Loading leaderboard...</p>
          ) : leaderboardError ? (
            <p className="arcade-leaderboard-message">{leaderboardError}</p>
          ) : leaderboard.length === 0 ? (
            <div className="arcade-leaderboard-empty">
              <span>🏆</span>
              <h3>No champions yet</h3>
              <p>Be the first player to finish a Snake game and claim the top spot!</p>
            </div>
          ) : (
            <>
              <div className="arcade-leaderboard-row arcade-leaderboard-header">
                <span>RANK</span>
                <span>PLAYER</span>
                <span>GAMES</span>
                <span>BEST SCORE</span>
              </div>
              {leaderboard.map((entry, index) => (
                <div className="arcade-leaderboard-row" key={entry.playerId}>
                  <strong className="arcade-rank">
                    {index === 0 ? '🥇' : index === 1 ? '🥈' : index === 2 ? '🥉' : `#${index + 1}`}
                  </strong>
                  <strong>{entry.playerName}</strong>
                  <span>{entry.gamesPlayed}</span>
                  <strong className="arcade-leaderboard-score">{entry.bestScore}</strong>
                </div>
              ))}
            </>
          )}
        </div>
      </section>

      <section className="arcade-section arcade-profile-section">
        <div className="arcade-section-heading">
          <div>
            <span className="arcade-eyebrow">PLAYER DASHBOARD</span>
            <h2>Your Gaming Profile</h2>
          </div>
        </div>

        {!isLoggedIn ? (
          <div className="arcade-profile-empty">
            <h3>Join the leaderboard!</h3>
            <p>Log in to view your gaming statistics and unlock achievements.</p>
            <button onClick={onLoginRequired}>Login to View Profile</button>
          </div>
        ) : profileLoading ? (
          <div className="arcade-profile-empty">Loading your player profile...</div>
        ) : profile ? (
          <>
            <div className="arcade-profile-stats">
              <div><strong>{profile.gamesPlayed}</strong><span>Games Played</span></div>
              <div><strong>{profile.bestScore}</strong><span>Personal Best</span></div>
              <div><strong>{profile.achievements.filter(item => item.earned).length}</strong><span>Achievements</span></div>
            </div>

            <h3 className="arcade-achievements-title">Your Achievements</h3>
            <div className="arcade-achievement-grid">
              {profile.achievements.map(item => (
                <article
                  key={item.id}
                  className={`arcade-achievement-card ${item.earned ? 'earned' : 'locked'}`}
                >
                  <span>{item.earned ? '🏆' : '🔒'}</span>
                  <div>
                    <strong>{item.name}</strong>
                    <p>{item.description}</p>
                  </div>
                  <small>{item.earned ? 'UNLOCKED' : 'LOCKED'}</small>
                </article>
              ))}
            </div>
          </>
        ) : (
          <div className="arcade-profile-empty">
            Your profile could not be loaded. Please refresh the page.
          </div>
        )}
      </section>

      <section className="arcade-section arcade-categories">
        <div className="arcade-section-heading">
          <div>
            <span className="arcade-eyebrow">FIND YOUR GAME</span>
            <h2>Game Categories</h2>
          </div>
        </div>
        <div className="arcade-category-grid">
          <div>🕹️ <strong>Arcade</strong></div>
          <div>🧠 <strong>Puzzle</strong></div>
          <div>🏎️ <strong>Racing</strong></div>
          <div>⚔️ <strong>Action</strong></div>
        </div>
      </section>

      <section className="arcade-player-panel">
        <div>
          <span className="arcade-eyebrow">YOUR GAMING JOURNEY</span>
          <h2>{isLoggedIn ? `Welcome, ${userName}!` : 'Your player profile awaits'}</h2>
          <p>
            {isLoggedIn
              ? 'Start playing to build your profile, collect achievements and compete on the leaderboard.'
              : 'Log in with your TechStore customer account to play free games and save your progress.'}
          </p>
        </div>
        <button onClick={isLoggedIn ? handlePlay : onLoginRequired}>
          {isLoggedIn ? 'Start Playing' : 'Login to Play'}
        </button>
      </section>

      <footer className="arcade-footer">
        <strong>TECHSTORE ARCADE</strong>
        <span>Play fair. Have fun. Keep leveling up.</span>
      </footer>
    </main>
  );
}

export default Arcade;
