const { Server } = require('socket.io');
const { Chess } = require('chess.js');
const { createHash, randomBytes } = require('node:crypto');
const Session = require('./models/Session');
const ArcadeScore = require('./models/ArcadeScore');
const ChessMatch = require('./models/ChessMatch');
const ChessTournament = require('./models/ChessTournament');

const rooms = new Map();
const tournamentRoomLocks = new Map();
const TEN_MINUTES = 10 * 60 * 1000;
const RECONNECT_GRACE_MS = 60 * 1000;
const ROOM_RETENTION_MS = 60 * 60 * 1000;

function hashToken(token) {
  return createHash('sha256').update(token).digest('hex');
}

function createRoomCode() {
  return randomBytes(4).toString('hex').slice(0, 6).toUpperCase();
}

function getRoomState(room, viewerColor = null) {
  const clocks = { ...room.clocks };
  if (!room.finished && room.activeSince && room.playersConnected.w && room.playersConnected.b) {
    const elapsed = Date.now() - room.activeSince;
    clocks[room.game.turn()] = Math.max(0, clocks[room.game.turn()] - elapsed);
  }

  const connectedPlayers = {
    w: room.playerSockets.w.size > 0,
    b: room.playerSockets.b.size > 0
  };
  const opponentColor = viewerColor === 'w' ? 'b' : viewerColor === 'b' ? 'w' : null;

  return {
    code: room.code,
    fen: room.game.fen(),
    history: room.game.history(),
    turn: room.game.turn(),
    clocks,
    players: room.players,
    playersJoined: room.playersJoined,
    connectedPlayers,
    opponentConnected: opponentColor ? connectedPlayers[opponentColor] : false,
    finished: room.finished,
    result: room.result,
    drawOffer: room.drawOffer || null,
    rematchOffer: room.rematchOffer || null,
    spectatorCount: room.spectators.size,
    tournament: room.tournament || null
  };
}

async function updateTournamentResult(room) {
  if (!room.tournament || room.tournamentResultSaved) return;

  const tournament = await ChessTournament.findById(room.tournament.tournamentId);
  if (!tournament) throw new Error('Tournament no longer exists.');

  let match = null;
  for (const round of tournament.rounds) {
    match = round.matches.id(room.tournament.matchId);
    if (match) break;
  }

  if (!match) throw new Error('Tournament fixture no longer exists.');
  if (match.status === 'completed') {
    room.tournamentResultSaved = true;
    return;
  }

  match.status = 'completed';
  match.result = room.result;
  match.completedAt = new Date();

  const white = tournament.participants.find(
    p => p.user_id.toString() === room.players.white.id
  );
  const black = tournament.participants.find(
    p => p.user_id.toString() === room.players.black.id
  );

  if (!white || !black) throw new Error('Tournament players could not be found.');

  if (room.result === 'draw') {
    white.points += 1;
    black.points += 1;
    white.draws += 1;
    black.draws += 1;
  } else if (room.result === 'w') {
    white.points += 3;
    white.wins += 1;
    black.losses += 1;
  } else {
    black.points += 3;
    black.wins += 1;
    white.losses += 1;
  }

  const allMatches = tournament.rounds.flatMap(round => round.matches);
  if (allMatches.every(item => ['completed', 'bye'].includes(item.status))) {
    tournament.status = 'completed';

    const standings = [...tournament.participants].sort((a, b) =>
      b.points - a.points ||
      b.wins - a.wins ||
      b.draws - a.draws ||
      a.name.localeCompare(b.name)
    );

    if (standings.length) {
      tournament.champion = {
        user_id: standings[0].user_id,
        name: standings[0].name
      };
    }
    tournament.completedAt = new Date();
  }

  await tournament.save();
  room.tournamentResultSaved = true;
}

async function saveRoomResult(room) {
  if (room.resultSaved || room.savingResult) return;
  room.savingResult = true;

  try {
    const white = room.players.white;
    const black = room.players.black;
    const completedAt = room.completedAt || new Date();

    const termination = room.termination ||
      (room.game.isCheckmate() ? 'checkmate' :
       room.game.isDraw() ? 'draw' : 'unknown');

    // Save or retrieve the same match using its unique room code.
    const match = await ChessMatch.findOneAndUpdate(
      { roomCode: room.code },
      {
        $setOnInsert: {
          white: { user_id: white.id, name: white.name },
          black: { user_id: black.id, name: black.name },
          result: room.result,
          roomCode: room.code,
          moves: room.game.history({ verbose: true }),
          pgn: room.game.pgn(),
          termination,
          timeControl: '10+0',
          tournament: room.tournament ? {
            tournamentId: room.tournament.tournamentId,
            matchId: room.tournament.matchId,
            title: room.tournament.title
          } : undefined,
          completedAt
        }
      },
      {
        upsert: true,
        new: true,
        setDefaultsOnInsert: true
      }
    );

    // Each player receives exactly one score record per match.
    await Promise.all([
      ArcadeScore.updateOne(
        { match_id: match._id, user_id: white.id },
        {
          $set: {
            game: 'chess',
            score: room.result === 'draw' ? 50 :
              room.result === 'w' ? 100 : 0
          },
          $setOnInsert: {
            user_id: white.id,
            match_id: match._id
          }
        },
        { upsert: true }
      ),
      ArcadeScore.updateOne(
        { match_id: match._id, user_id: black.id },
        {
          $set: {
            game: 'chess',
            score: room.result === 'draw' ? 50 :
              room.result === 'b' ? 100 : 0
          },
          $setOnInsert: {
            user_id: black.id,
            match_id: match._id
          }
        },
        { upsert: true }
      )
    ]);

    if (room.tournament) {
      await updateTournamentResult(room);
    }

    room.resultSaved = true;
    console.log('Multiplayer chess match saved:', room.code);
  } catch (error) {
    console.error('Could not save chess result:', error.message);
    if (!room.resultSaved && !room.resultRetryTimer) {
      room.resultRetryTimer = setTimeout(() => {
        room.resultRetryTimer = null;
        saveRoomResult(room);
      }, 5000);
      room.resultRetryTimer.unref?.();
    }
  } finally {
    room.savingResult = false;
  }
}

function attachChessMultiplayer(httpServer) {
  const allowedOrigins = (process.env.CLIENT_ORIGIN || 'http://localhost:5173')
    .split(',')
    .map(origin => origin.trim())
    .filter(Boolean);

  const io = new Server(httpServer, {
    cors: { origin: allowedOrigins, methods: ['GET', 'POST'] },
    allowRequest: (req, callback) => {
      const origin = req.headers.origin;
      callback(null, !origin || allowedOrigins.includes(origin));
    }
  });

  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth?.token;
      if (!token || !/^[A-Za-z0-9_-]+$/.test(token)) {
        return next(new Error('Please log in to play multiplayer chess.'));
      }

      const session = await Session.findOne({
        token_hash: hashToken(token),
        expires_at: { $gt: new Date() }
      }).populate('user_id');

      if (!session?.user_id || session.user_id.role !== 'customer') {
        return next(new Error('A customer account is required.'));
      }

      socket.data.user = {
        id: session.user_id._id.toString(),
        name: session.user_id.name
      };
      next();
    } catch {
      next(new Error('Unable to verify your login session.'));
    }
  });

  function sendRoom(room) {
    for (const socketId of io.sockets.adapter.rooms.get(room.code) || []) {
      const socket = io.sockets.sockets.get(socketId);
      if (!socket) continue;

      const playerSide = playerColor(room, socket.data.user?.id);
      const color = playerSide && room.playerSockets[playerSide].has(socket.id)
        ? playerSide
        : null;
      socket.emit('chess:state', getRoomState(room, color));
    }
  }

  function sendSpectatorCount(room) {
    io.to(room.code).emit('chess:spectators', room.spectators.size);
  }

  async function finishRoom(room, result, termination = 'unknown') {
    if (room.finished) return;
    room.finished = true;
    room.result = result;
    room.termination = termination;
    room.completedAt = new Date();
    room.activeSince = null;
    for (const color of ['w', 'b']) {
      if (room.disconnectTimers[color]) {
        clearTimeout(room.disconnectTimers[color]);
        room.disconnectTimers[color] = null;
      }
    }
    await saveRoomResult(room);
    sendRoom(room);
  }

  function updateClock(room) {
    if (room.finished || !room.activeSince || !room.playersConnected.w || !room.playersConnected.b) return;

    const color = room.game.turn();
    const elapsed = Date.now() - room.activeSince;
    room.clocks[color] = Math.max(0, room.clocks[color] - elapsed);
    room.activeSince = Date.now();

    if (room.clocks[color] <= 0) {
      finishRoom(room, color === 'w' ? 'b' : 'w', 'timeout');
    } else {
      io.to(room.code).emit('chess:clock', room.clocks);
    }
  }

  function makeRoom(code, white, black, tournament = null) {
    return {
      code,
      createdAt: Date.now(),
      game: new Chess(),
      clocks: { w: TEN_MINUTES, b: TEN_MINUTES },
      activeSince: null,
      players: { white, black },
      playersJoined: false,
      playerSockets: { w: new Set(), b: new Set() },
      playersConnected: { w: false, b: false },
      disconnectTimers: { w: null, b: null },
      finished: false,
      result: null,
      termination: null,
      completedAt: null,
      drawOffer: null,
      rematchOffer: null,
      resultSaved: false,
      savingResult: false,
      resultRetryTimer: null,
      tournamentResultSaved: false,
      tournament,
      rematchRoomCode: null,
      spectators: new Set()
    };
  }

  function playerColor(room, userId) {
    if (room.players.white.id === userId) return 'w';
    if (room.players.black?.id === userId) return 'b';
    return null;
  }

  function scheduleDisconnectExpiry(room, color) {
    if (room.finished || !room.playersJoined || room.playersConnected[color] ||
        room.disconnectTimers[color]) return;

    room.disconnectTimers[color] = setTimeout(() => {
      room.disconnectTimers[color] = null;
      if (!room.finished && !room.playersConnected[color]) {
        finishRoom(room, color === 'w' ? 'b' : 'w', 'abandonment');
      }
    }, RECONNECT_GRACE_MS);
    room.disconnectTimers[color].unref?.();
  }

  function removePlayerSocket(socket, room, color, leaveSubscription = true) {
    updateClock(room);
    room.playerSockets[color].delete(socket.id);
    room.playersConnected[color] = room.playerSockets[color].size > 0;

    if (leaveSubscription) socket.leave(room.code);

    if (!room.playersConnected.w || !room.playersConnected.b) {
      room.activeSince = null;
    }

    scheduleDisconnectExpiry(room, color);

    sendRoom(room);
  }

  function leavePlayerRoom(socket) {
    const code = socket.data.roomCode;
    const room = code ? rooms.get(code) : null;
    const color = room ? playerColor(room, socket.data.user?.id) : null;

    if (room && color && room.playerSockets[color].has(socket.id)) {
      removePlayerSocket(socket, room, color);
    } else if (code) {
      socket.leave(code);
    }
    socket.data.roomCode = null;
  }

  function leaveSpectatorRoom(socket) {
    const code = socket.data.spectatingRoomCode;
    if (!code) return;

    const room = rooms.get(code);
    if (room) {
      room.spectators.delete(socket.id);
      sendSpectatorCount(room);
    }
    socket.leave(code);
    socket.data.spectatingRoomCode = null;
  }

  function attachPlayerSocket(socket, room, color) {
    leavePlayerRoom(socket);
    leaveSpectatorRoom(socket);

    if (room.disconnectTimers[color]) {
      clearTimeout(room.disconnectTimers[color]);
      room.disconnectTimers[color] = null;
    }

    socket.join(room.code);
    socket.data.roomCode = room.code;
    room.playerSockets[color].add(socket.id);
    room.playersConnected[color] = true;

    if (room.playersConnected.w && room.playersConnected.b && !room.finished && !room.activeSince) {
      room.activeSince = Date.now();
    }
    sendRoom(room);
  }

  async function withTournamentRoomLock(key, operation) {
    const previous = tournamentRoomLocks.get(key) || Promise.resolve();
    let release;
    const current = new Promise(resolve => { release = resolve; });
    tournamentRoomLocks.set(key, current);
    await previous;

    try {
      return await operation();
    } finally {
      release();
      if (tournamentRoomLocks.get(key) === current) tournamentRoomLocks.delete(key);
    }
  }

  io.on('connection', socket => {
    const user = socket.data.user;

    socket.on('chess:create-room', callback => {
      if (typeof callback !== 'function') return;

      leavePlayerRoom(socket);
      leaveSpectatorRoom(socket);
      let code;
      do { code = createRoomCode(); } while (rooms.has(code));

      const room = makeRoom(code, { id: user.id, name: user.name }, null);
      rooms.set(code, room);
      attachPlayerSocket(socket, room, 'w');

      callback({ success: true, color: 'w', state: getRoomState(room, 'w') });
    });

    socket.on('chess:join-room', (rawCode, callback) => {
      if (typeof callback !== 'function') return;

      const code = String(rawCode || '').trim().toUpperCase();
      const room = rooms.get(code);

      if (!room) return callback({ success: false, error: 'Room not found.' });
      if (room.tournament) return callback({ success: false, error: 'This is a scheduled tournament fixture. Join it from Tournament Center.' });
      if (room.finished) return callback({ success: false, error: 'This game has ended.' });
      if (room.players.white.id === user.id) {
        return callback({ success: false, error: 'You created this room. Share the code with another player.' });
      }
      if (room.players.black && room.players.black.id !== user.id) {
        return callback({ success: false, error: 'This room is already full.' });
      }

      leavePlayerRoom(socket);
      leaveSpectatorRoom(socket);
      room.players.black = { id: user.id, name: user.name };
      room.playersJoined = true;
      attachPlayerSocket(socket, room, 'b');

      callback({ success: true, color: 'b', state: getRoomState(room, 'b') });
      sendRoom(room);
    });

    socket.on('chess:reconnect-room', (rawCode, callback) => {
      if (typeof callback !== 'function') return;

      const code = String(rawCode || '').trim().toUpperCase();
      const room = rooms.get(code);

      if (!room) {
        return callback({ success: false, error: 'This game is no longer available.' });
      }

      if (room.rematchRoomCode) {
        const rematchRoom = rooms.get(room.rematchRoomCode);
        const rematchColor = rematchRoom ? playerColor(rematchRoom, user.id) : null;
        if (!rematchRoom || !rematchColor) {
          return callback({ success: false, error: 'The rematch is no longer available.' });
        }

        attachPlayerSocket(socket, rematchRoom, rematchColor);
        return callback({
          success: true,
          color: rematchColor,
          code: rematchRoom.code,
          state: getRoomState(rematchRoom, rematchColor)
        });
      }

      const color = playerColor(room, user.id);
      if (!color) {
        return callback({ success: false, error: 'You are not a player in this room.' });
      }

      attachPlayerSocket(socket, room, color);

      callback({
        success: true,
        color,
        state: getRoomState(room, color)
      });

      sendRoom(room);
    });

    async function enterTournamentRoom(details, color, callback) {
      if (typeof callback !== 'function') return;

      const lockKey = `${details?.tournamentId || ''}:${details?.matchId || ''}`;
      await withTournamentRoomLock(lockKey, async () => {
      try {
        const tournament = await ChessTournament.findById(details?.tournamentId);
        if (!tournament || tournament.status !== 'in-progress') {
          return callback({ success: false, error: 'Tournament is not active.' });
        }

        let match = null;
        for (const round of tournament.rounds) {
          match = round.matches.id(details.matchId);
          if (match) break;
        }

        if (!match || !match.white || !match.black) {
          return callback({ success: false, error: 'Tournament fixture not found.' });
        }

        const expected = color === 'w' ? match.white : match.black;
        if (expected.user_id.toString() !== user.id) {
          return callback({ success: false, error: 'You are not assigned to this side of the fixture.' });
        }

        if (match.status === 'completed') {
          return callback({ success: false, error: 'This fixture has already finished.' });
        }

        if (match.roomCode) {
          const existing = rooms.get(match.roomCode);
          if (existing) {
            if (color === 'w' && existing.players.white.id === user.id) {
              attachPlayerSocket(socket, existing, color);
              return callback({ success: true, color, state: getRoomState(existing, color) });
            }
            if (color === 'b' && existing.players.black.id === user.id) {
              existing.playersJoined = true;
              attachPlayerSocket(socket, existing, color);
              callback({ success: true, color, state: getRoomState(existing, color) });
              sendRoom(existing);
              return;
            }
          }
          return callback({ success: false, error: 'This fixture room is no longer active. Ask the tournament creator to arrange a restart.' });
        }

        if (color === 'w') {
          leavePlayerRoom(socket);
          leaveSpectatorRoom(socket);
          const code = createRoomCode();
          const room = makeRoom(
            code,
            { id: match.white.user_id.toString(), name: match.white.name },
            { id: match.black.user_id.toString(), name: match.black.name },
            { tournamentId: tournament._id.toString(), matchId: match._id.toString(), title: tournament.title }
          );

          match.status = 'playing';
          match.roomCode = code;
          await tournament.save();

          rooms.set(code, room);
          attachPlayerSocket(socket, room, color);
          callback({ success: true, color, state: getRoomState(room, color) });
          return;
        }

        return callback({ success: false, error: 'The White player must open this fixture first.' });
      } catch (error) {
        console.error('Tournament room:', error.message);
        callback({ success: false, error: 'Could not open tournament fixture.' });
      }
      });
    }

    socket.on('chess:create-tournament-room', (details, callback) => {
      enterTournamentRoom(details, 'w', callback);
    });

    socket.on('chess:join-tournament-room', (details, callback) => {
      enterTournamentRoom(details, 'b', callback);
    });

    socket.on('chess:make-move', async (move, callback) => {
      const room = rooms.get(socket.data.roomCode);
      if (!room) {
        if (typeof callback === 'function') callback({ success: false, error: 'Room not found.' });
        return;
      }

      const color = room.players.white.id === user.id
        ? 'w'
        : room.players.black?.id === user.id ? 'b' : null;

      if (!color || room.finished || !room.playersJoined || room.game.turn() !== color) {
        if (typeof callback === 'function') callback({ success: false, error: 'It is not your turn.' });
        return;
      }

      updateClock(room);
      if (room.finished) {
        if (typeof callback === 'function') callback({ success: false, error: 'Your clock has run out.' });
        return;
      }

      try {
        room.game.move({
          from: move.from,
          to: move.to,
          promotion: move.promotion || 'q'
        });
      } catch {
        if (typeof callback === 'function') callback({ success: false, error: 'That move is not legal.' });
        return;
      }

      room.activeSince = Date.now();

      if (room.game.isGameOver()) {
        const result = room.game.isDraw()
          ? 'draw'
          : room.game.turn() === 'w' ? 'b' : 'w';
        await finishRoom(
          room,
          result,
          room.game.isCheckmate() ? 'checkmate' : 'draw'
        );
      } else {
        sendRoom(room);
      }

      if (typeof callback === 'function') callback({ success: true });
    });

    socket.on('chess:draw-offer', (callback) => {
      const room = rooms.get(socket.data.roomCode);
      if (!room || room.finished || !room.playersJoined) {
        return callback?.({ success: false, error: 'No active multiplayer game.' });
      }

      const color = room.players.white.id === user.id
        ? 'w'
        : room.players.black?.id === user.id ? 'b' : null;

      if (!color) {
        return callback?.({ success: false, error: 'Only players can offer a draw.' });
      }

      if (room.drawOffer) {
        return callback?.({ success: false, error: 'A draw offer is already pending.' });
      }

      room.drawOffer = { from: color, name: user.name };
      sendRoom(room);
      callback?.({ success: true });
    });

    socket.on('chess:draw-response', async (accepted, callback) => {
      const room = rooms.get(socket.data.roomCode);
      if (!room || room.finished || !room.drawOffer) {
        return callback?.({ success: false, error: 'There is no pending draw offer.' });
      }

      const color = room.players.white.id === user.id
        ? 'w'
        : room.players.black?.id === user.id ? 'b' : null;

      if (!color || color === room.drawOffer.from) {
        return callback?.({ success: false, error: 'Only your opponent can respond to this offer.' });
      }

      if (accepted === true) {
        room.drawOffer = null;
        await finishRoom(room, 'draw', 'agreement');
      } else {
        room.drawOffer = null;
        sendRoom(room);
      }

      callback?.({ success: true });
    });

    socket.on('chess:draw-cancel', callback => {
      const room = rooms.get(socket.data.roomCode);
      if (!room || !room.drawOffer || room.finished) {
        return callback?.({ success: false, error: 'There is no pending draw offer.' });
      }

      const color = room.players.white.id === user.id
        ? 'w'
        : room.players.black?.id === user.id ? 'b' : null;

      if (!color || color !== room.drawOffer.from) {
        return callback?.({ success: false, error: 'Only the player who offered the draw cancel it.' });
      }

      room.drawOffer = null;
      sendRoom(room);
      callback?.({ success: true });
    });

    socket.on('chess:resign', async callback => {
      const room = rooms.get(socket.data.roomCode);
      if (!room || room.finished) {
        if (typeof callback === 'function') callback({ success: false, error: 'Game is not active.' });
        return;
      }

      const color = room.players.white.id === user.id
        ? 'w'
        : room.players.black?.id === user.id ? 'b' : null;

      if (!color) {
        if (typeof callback === 'function') callback({ success: false, error: 'Only players can resign.' });
        return;
      }

      await finishRoom(room, color === 'w' ? 'b' : 'w', 'resignation');
      if (typeof callback === 'function') callback({ success: true });
    });

    socket.on('chess:rematch-request', callback => {
      const room = rooms.get(socket.data.roomCode);

      if (!room || !room.finished || !room.playersJoined || room.tournament) {
        return callback?.({ success: false, error: 'Rematch is not available for this game.' });
      }

      const color = room.players.white.id === user.id
        ? 'w'
        : room.players.black?.id === user.id ? 'b' : null;

      if (!color) {
        return callback?.({ success: false, error: 'Only match players can request a rematch.' });
      }

      if (room.rematchOffer) {
        return callback?.({ success: false, error: 'A rematch request is already pending.' });
      }

      room.rematchOffer = { from: color, name: user.name };
      sendRoom(room);
      callback?.({ success: true });
    });

    socket.on('chess:rematch-response', (accepted, callback) => {
      const room = rooms.get(socket.data.roomCode);

      if (!room || !room.finished || !room.rematchOffer) {
        return callback?.({ success: false, error: 'There is no pending rematch request.' });
      }

      const color = room.players.white.id === user.id
        ? 'w'
        : room.players.black?.id === user.id ? 'b' : null;

      if (!color || color === room.rematchOffer.from) {
        return callback?.({ success: false, error: 'Only your opponent can respond.' });
      }

      if (accepted !== true) {
        room.rematchOffer = null;
        sendRoom(room);
        callback?.({ success: true, declined: true });
        return;
      }

      let code;
      do { code = createRoomCode(); } while (rooms.has(code));

      const newRoom = makeRoom(
        code,
        { ...room.players.white },
        { ...room.players.black }
      );

      newRoom.playersJoined = true;
      rooms.set(code, newRoom);

      room.rematchOffer = null;
      room.rematchRoomCode = code;

      for (const color of ['w', 'b']) {
        for (const socketId of [...room.playerSockets[color]]) {
          const playerSocket = io.sockets.sockets.get(socketId);
          if (!playerSocket) continue;

          attachPlayerSocket(playerSocket, newRoom, color);
          playerSocket.emit('chess:rematch-created', {
            code,
            color,
            state: getRoomState(newRoom, color)
          });
        }
        scheduleDisconnectExpiry(newRoom, color);
      }

      sendRoom(room);
      sendRoom(newRoom);
      callback?.({ success: true, code });
    });

    socket.on('chess:watch-room', (rawCode, callback) => {
      if (typeof callback !== 'function') return;

      const code = String(rawCode || '').trim().toUpperCase();
      const room = rooms.get(code);

      if (!room) return callback({ success: false, error: 'Game not found or no longer active on this server.' });

      leavePlayerRoom(socket);
      leaveSpectatorRoom(socket);
      socket.join(code);
      socket.data.spectatingRoomCode = code;
      room.spectators.add(socket.id);

      callback({
        success: true,
        state: getRoomState(room),
        spectatorCount: room.spectators.size
      });

      sendSpectatorCount(room);
    });

    socket.on('chess:leave-room', () => {
      leavePlayerRoom(socket);
      leaveSpectatorRoom(socket);
    });

    socket.on('disconnect', () => {
      leavePlayerRoom(socket);
      leaveSpectatorRoom(socket);
    });
  });

  setInterval(() => {
    for (const room of rooms.values()) {
      if (!room.finished) updateClock(room);
      if (room.finished && Date.now() - room.completedAt.getTime() >= ROOM_RETENTION_MS &&
          room.resultSaved && !room.playersConnected.w && !room.playersConnected.b &&
          room.spectators.size === 0) {
        if (room.resultRetryTimer) clearTimeout(room.resultRetryTimer);
        rooms.delete(room.code);
      } else if (!room.playersJoined && Date.now() - room.createdAt >= ROOM_RETENTION_MS &&
          room.playerSockets.w.size === 0 && room.spectators.size === 0) {
        rooms.delete(room.code);
      }
    }
  }, 1000).unref();

  return io;
}

module.exports = attachChessMultiplayer;
