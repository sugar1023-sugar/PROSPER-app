require('dotenv').config();
const assert = require('node:assert/strict');
const { after, before, beforeEach, test } = require('node:test');
const mongoose = require('mongoose');
const ArcadeScore = require('../src/models/ArcadeScore');
const ChessMatch = require('../src/models/ChessMatch');
const ChessTournament = require('../src/models/ChessTournament');
const {
  isTournamentFixtureDuplicateKeyError,
  persistRoomResult
} = require('../src/chessResultPersistence');

const testDatabase = 'tech4youth_chess_tournament_test';

before(async () => {
  await mongoose.connect(process.env.MONGO_URI, { dbName: testDatabase });
  await Promise.all([
    ArcadeScore.init(),
    ChessMatch.init(),
    ChessTournament.init()
  ]);
});

beforeEach(async () => {
  await Promise.all([
    ArcadeScore.deleteMany({}),
    ChessMatch.deleteMany({}),
    ChessTournament.deleteMany({})
  ]);
});

after(async () => {
  await Promise.all([
    ArcadeScore.deleteMany({}),
    ChessMatch.deleteMany({}),
    ChessTournament.deleteMany({})
  ]);
  await mongoose.disconnect();
});

async function createTournament(roundFixtures) {
  const players = new Map();
  const rounds = roundFixtures.map((fixtures, index) => ({
    number: index + 1,
    matches: fixtures.map(([whiteName, blackName]) => {
      for (const name of [whiteName, blackName]) {
        if (!players.has(name)) players.set(name, new mongoose.Types.ObjectId());
      }

      return {
        white: { user_id: players.get(whiteName), name: whiteName },
        black: { user_id: players.get(blackName), name: blackName },
        status: 'playing'
      };
    })
  }));

  const tournament = await ChessTournament.create({
    title: 'Result concurrency test',
    createdBy: players.values().next().value,
    maxPlayers: players.size,
    participants: [...players].map(([name, user_id]) => ({ user_id, name })),
    rounds,
    status: 'in-progress',
    startedAt: new Date()
  });

  return { tournament, players };
}

function roomFor(tournament, fixture, result, roomCode) {
  return {
    code: roomCode,
    players: {
      white: { id: fixture.white.user_id.toString(), name: fixture.white.name },
      black: { id: fixture.black.user_id.toString(), name: fixture.black.name }
    },
    result,
    completedAt: new Date(),
    termination: 'resignation',
    game: {
      isCheckmate: () => false,
      isDraw: () => false,
      history: () => [],
      pgn: () => ''
    },
    tournament: {
      tournamentId: tournament._id.toString(),
      matchId: fixture._id.toString(),
      title: tournament.title
    }
  };
}

test('completes a fixture and saves its match history and player scores', async () => {
  const { tournament } = await createTournament([[['Alice', 'Bob']]]);
  const fixture = tournament.rounds[0].matches[0];

  await persistRoomResult(roomFor(tournament, fixture, 'w', 'TOURNA1'));

  const updated = await ChessTournament.findById(tournament._id);
  assert.equal(updated.rounds[0].matches[0].status, 'completed');
  assert.equal(updated.rounds[0].matches[0].result, 'w');
  assert.equal(updated.participants.find(p => p.name === 'Alice').points, 3);
  assert.equal(updated.participants.find(p => p.name === 'Alice').wins, 1);
  assert.equal(updated.participants.find(p => p.name === 'Bob').losses, 1);
  assert.equal(updated.status, 'completed');
  assert.equal(updated.champion.name, 'Alice');
  assert.equal(await ChessMatch.countDocuments({ roomCode: 'TOURNA1' }), 1);
  assert.equal(await ArcadeScore.countDocuments({ game: 'chess' }), 2);
});

test('creates a unique partial index for tournament fixture matches', async () => {
  const indexes = await ChessMatch.collection.listIndexes().toArray();
  const fixtureIndex = indexes.find(index =>
    index.key['tournament.matchId'] === 1
  );

  assert.ok(fixtureIndex);
  assert.equal(fixtureIndex.unique, true);
  assert.deepEqual(fixtureIndex.partialFilterExpression, {
    'tournament.matchId': { $type: 'objectId' }
  });
});

test('identifies only duplicate-key errors for the tournament fixture index', () => {
  const matchId = new mongoose.Types.ObjectId();
  const fixtureError = {
    code: 11000,
    keyPattern: { 'tournament.matchId': 1 },
    keyValue: { 'tournament.matchId': matchId }
  };
  const roomCodeError = {
    code: 11000,
    keyPattern: { roomCode: 1 },
    keyValue: { roomCode: 'ROOM01' }
  };
  const otherIndexError = {
    code: 11000,
    indexName: 'roomCode_1',
    keyPattern: { 'tournament.matchId': 1 },
    keyValue: { 'tournament.matchId': matchId }
  };

  assert.equal(isTournamentFixtureDuplicateKeyError(fixtureError, matchId), true);
  assert.equal(isTournamentFixtureDuplicateKeyError({
    code: 11000,
    errorResponse: {
      errmsg: 'E11000 duplicate key error collection: db.matches index: tournament.matchId_1 dup key',
      keyValue: { 'tournament.matchId': matchId }
    }
  }, matchId), true);
  assert.equal(isTournamentFixtureDuplicateKeyError(roomCodeError, matchId), false);
  assert.equal(isTournamentFixtureDuplicateKeyError(otherIndexError, matchId), false);
  assert.equal(isTournamentFixtureDuplicateKeyError({
    code: 11000,
    keyPattern: { 'tournament.matchId': 1 },
    keyValue: { 'tournament.matchId': new mongoose.Types.ObjectId() }
  }, matchId), false);
  assert.equal(isTournamentFixtureDuplicateKeyError({
    code: 121,
    keyPattern: { 'tournament.matchId': 1 }
  }, matchId), false);
});

test('duplicate fixture results do not award points or duplicate match records and scores', async () => {
  const { tournament } = await createTournament([[['Casey', 'Drew']]]);
  const fixture = tournament.rounds[0].matches[0];
  const room = roomFor(tournament, fixture, 'draw', 'TOURNA2');

  await persistRoomResult(room);
  await persistRoomResult(room);

  const updated = await ChessTournament.findById(tournament._id);
  assert.equal(updated.participants.find(p => p.name === 'Casey').points, 1);
  assert.equal(updated.participants.find(p => p.name === 'Casey').draws, 1);
  assert.equal(updated.participants.find(p => p.name === 'Drew').points, 1);
  assert.equal(updated.participants.find(p => p.name === 'Drew').draws, 1);
  assert.equal(await ChessMatch.countDocuments({ roomCode: 'TOURNA2' }), 1);
  assert.equal(await ArcadeScore.countDocuments({
    match_id: { $in: (await ChessMatch.find({ roomCode: 'TOURNA2' })).map(match => match._id) }
  }), 2);
});

test('different room codes use one canonical match and award fixture statistics once', async () => {
  const { tournament } = await createTournament([[['Riley', 'Sam']]]);
  const fixture = tournament.rounds[0].matches[0];

  await persistRoomResult(roomFor(tournament, fixture, 'w', 'TOURNA7'));
  await persistRoomResult(roomFor(tournament, fixture, 'w', 'TOURNA8'));

  const matches = await ChessMatch.find({ 'tournament.matchId': fixture._id });
  assert.equal(matches.length, 1);
  assert.equal(await ArcadeScore.countDocuments({ match_id: matches[0]._id }), 2);
  assert.equal(await ArcadeScore.countDocuments({ game: 'chess' }), 2);

  const updated = await ChessTournament.findById(tournament._id);
  assert.equal(updated.participants.find(p => p.name === 'Riley').points, 3);
  assert.equal(updated.participants.find(p => p.name === 'Riley').wins, 1);
  assert.equal(updated.participants.find(p => p.name === 'Sam').losses, 1);
});

test('simultaneous different-room submissions use one canonical match and score pair', async () => {
  const { tournament } = await createTournament([[['Taylor', 'Uma']]]);
  const fixture = tournament.rounds[0].matches[0];

  await Promise.all([
    persistRoomResult(roomFor(tournament, fixture, 'draw', 'TOURNA9')),
    persistRoomResult(roomFor(tournament, fixture, 'draw', 'TOURNA10'))
  ]);

  const matches = await ChessMatch.find({ 'tournament.matchId': fixture._id });
  assert.equal(matches.length, 1);
  assert.equal(await ArcadeScore.countDocuments({ match_id: matches[0]._id }), 2);
  assert.equal(await ArcadeScore.countDocuments({ game: 'chess' }), 2);

  const updated = await ChessTournament.findById(tournament._id);
  assert.equal(updated.participants.find(p => p.name === 'Taylor').points, 1);
  assert.equal(updated.participants.find(p => p.name === 'Taylor').draws, 1);
  assert.equal(updated.participants.find(p => p.name === 'Uma').points, 1);
  assert.equal(updated.participants.find(p => p.name === 'Uma').draws, 1);
});

test('simultaneous fixture completions preserve shared participant statistics', async () => {
  const { tournament } = await createTournament([
    [['Morgan', 'Nico']],
    [['Olivia', 'Morgan']]
  ]);
  const first = tournament.rounds[0].matches[0];
  const second = tournament.rounds[1].matches[0];

  await Promise.all([
    persistRoomResult(roomFor(tournament, first, 'w', 'TOURNA3')),
    persistRoomResult(roomFor(tournament, second, 'w', 'TOURNA4'))
  ]);

  const updated = await ChessTournament.findById(tournament._id);
  const sharedPlayer = updated.participants.find(p => p.name === 'Morgan');
  assert.equal(sharedPlayer.points, 3);
  assert.equal(sharedPlayer.wins, 1);
  assert.equal(sharedPlayer.losses, 1);
  assert.equal(await ChessMatch.countDocuments({ roomCode: /^TOURNA[34]$/ }), 2);
  assert.equal(await ArcadeScore.countDocuments({ game: 'chess' }), 4);
});

test('simultaneous final fixtures complete the tournament with the correct champion', async () => {
  const { tournament } = await createTournament([
    [['Avery', 'Blake'], ['Casey', 'Devon']]
  ]);
  const [first, second] = tournament.rounds[0].matches;

  await Promise.all([
    persistRoomResult(roomFor(tournament, first, 'w', 'TOURNA5')),
    persistRoomResult(roomFor(tournament, second, 'draw', 'TOURNA6'))
  ]);

  const updated = await ChessTournament.findById(tournament._id);
  assert.equal(updated.rounds[0].matches.every(match => match.status === 'completed'), true);
  assert.equal(updated.status, 'completed');
  assert.equal(updated.champion.name, 'Avery');
  assert.equal(updated.participants.find(p => p.name === 'Avery').points, 3);
  assert.equal(updated.participants.find(p => p.name === 'Casey').points, 1);
  assert.equal(await ChessMatch.countDocuments({ roomCode: /^TOURNA[56]$/ }), 2);
  assert.equal(await ArcadeScore.countDocuments({ game: 'chess' }), 4);
});
