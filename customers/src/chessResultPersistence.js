const mongoose = require('mongoose');
const ArcadeScore = require('./models/ArcadeScore');
const ChessMatch = require('./models/ChessMatch');
const ChessTournament = require('./models/ChessTournament');

const TOURNAMENT_FIXTURE_INDEX = 'tournament.matchId_1';

function isTournamentFixtureDuplicateKeyError(error, matchId) {
  if (error?.code !== 11000) return false;

  const response = error.errorResponse || error;
  const keyPattern = error.keyPattern || response.keyPattern;
  const keyValue = error.keyValue || response.keyValue;
  const reportedIndexName = error.indexName || response.indexName ||
    (typeof error.index === 'string' ? error.index : null) ||
    (typeof response.index === 'string' ? response.index : null);
  const message = error.message || response.errmsg || '';
  const messageNamesFixtureIndex = new RegExp(
    `\\bindex:\\s*${TOURNAMENT_FIXTURE_INDEX.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?:\\s|$)`
  ).test(message);

  if (reportedIndexName && reportedIndexName !== TOURNAMENT_FIXTURE_INDEX) {
    return false;
  }

  if (keyPattern) {
    const patternKeys = Object.keys(keyPattern);
    if (
      patternKeys.length !== 1 ||
      keyPattern['tournament.matchId'] !== 1
    ) {
      return false;
    }
  } else if (
    reportedIndexName !== TOURNAMENT_FIXTURE_INDEX &&
    !messageNamesFixtureIndex
  ) {
    return false;
  }

  if (keyValue) {
    const valueKeys = Object.keys(keyValue);
    if (
      valueKeys.length !== 1 ||
      valueKeys[0] !== 'tournament.matchId' ||
      String(keyValue['tournament.matchId']) !== String(matchId)
    ) {
      return false;
    }
  }

  return true;
}

function getResultIncrements(result) {
  if (result === 'draw') {
    return {
      [`participants.$[white].points`]: 1,
      [`participants.$[white].draws`]: 1,
      [`participants.$[black].points`]: 1,
      [`participants.$[black].draws`]: 1
    };
  }

  if (result === 'w') {
    return {
      [`participants.$[white].points`]: 3,
      [`participants.$[white].wins`]: 1,
      [`participants.$[black].losses`]: 1
    };
  }

  if (result === 'b') {
    return {
      [`participants.$[black].points`]: 3,
      [`participants.$[black].wins`]: 1,
      [`participants.$[white].losses`]: 1
    };
  }

  throw new Error('Tournament result is invalid.');
}

async function updateTournamentResult(room, session) {
  if (!room.tournament) return;

  const whiteId = new mongoose.Types.ObjectId(room.players.white.id);
  const blackId = new mongoose.Types.ObjectId(room.players.black.id);
  const matchId = new mongoose.Types.ObjectId(room.tournament.matchId);
  const completedAt = room.completedAt || new Date();

  const update = await ChessTournament.updateOne(
    {
      _id: room.tournament.tournamentId,
      status: 'in-progress',
      rounds: {
        $elemMatch: {
          matches: {
            $elemMatch: {
              _id: matchId,
              status: { $in: ['pending', 'playing'] },
              'white.user_id': whiteId,
              'black.user_id': blackId
            }
          }
        }
      },
      participants: {
        $all: [
          { $elemMatch: { user_id: whiteId } },
          { $elemMatch: { user_id: blackId } }
        ]
      }
    },
    {
      $set: {
        'rounds.$[round].matches.$[fixture].status': 'completed',
        'rounds.$[round].matches.$[fixture].result': room.result,
        'rounds.$[round].matches.$[fixture].completedAt': completedAt
      },
      $inc: getResultIncrements(room.result)
    },
    {
      arrayFilters: [
        { 'round.matches._id': matchId },
        {
          'fixture._id': matchId,
          'fixture.status': { $in: ['pending', 'playing'] }
        },
        { 'white.user_id': whiteId },
        { 'black.user_id': blackId }
      ],
      session
    }
  );

  if (update.modifiedCount === 0) {
    const current = await ChessTournament.findById(room.tournament.tournamentId)
      .select({ status: 1, 'rounds.matches': 1 })
      .session(session);
    if (!current) throw new Error('Tournament no longer exists.');

    let fixture = null;
    for (const round of current.rounds) {
      fixture = round.matches.id(matchId);
      if (fixture) break;
    }

    if (!fixture) throw new Error('Tournament fixture no longer exists.');
    if (fixture.status !== 'completed' || fixture.result !== room.result) {
      throw new Error('Tournament fixture could not be completed safely.');
    }
  }

  const tournament = await ChessTournament.findById(room.tournament.tournamentId)
    .session(session);
  if (!tournament) throw new Error('Tournament no longer exists.');

  const allMatches = tournament.rounds.flatMap(round => round.matches);
  if (!allMatches.length ||
      !allMatches.every(match => ['completed', 'bye'].includes(match.status))) {
    return;
  }

  const standings = [...tournament.participants].sort((a, b) =>
    b.points - a.points ||
    b.wins - a.wins ||
    b.draws - a.draws ||
    a.name.localeCompare(b.name)
  );
  if (!standings.length) throw new Error('Tournament has no participants.');

  const completion = await ChessTournament.updateOne(
    {
      _id: tournament._id,
      status: 'in-progress',
      $expr: {
        $allElementsTrue: [{
          $map: {
            input: '$rounds',
            as: 'round',
            in: {
              $allElementsTrue: [{
                $map: {
                  input: '$$round.matches',
                  as: 'fixture',
                  in: { $in: ['$$fixture.status', ['completed', 'bye']] }
                }
              }]
            }
          }
        }]
      }
    },
    {
      $set: {
        status: 'completed',
        champion: {
          user_id: standings[0].user_id,
          name: standings[0].name
        },
        completedAt: new Date()
      }
    },
    { session }
  );

  if (completion.modifiedCount === 0 && tournament.status !== 'completed') {
    throw new Error('Tournament completion changed concurrently.');
  }
}

async function persistRoomResult(room) {
  const white = room.players.white;
  const black = room.players.black;
  const completedAt = room.completedAt || new Date();
  const termination = room.termination ||
    (room.game.isCheckmate() ? 'checkmate' :
     room.game.isDraw() ? 'draw' : 'unknown');
  const matchIdentity = room.tournament
    ? { 'tournament.matchId': new mongoose.Types.ObjectId(room.tournament.matchId) }
    : { roomCode: room.code };

  for (let attempt = 0; ; attempt += 1) {
    const session = await mongoose.startSession();
    try {
      await session.withTransaction(async () => {
        const match = await ChessMatch.findOneAndUpdate(
          matchIdentity,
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
            returnDocument: 'after',
            setDefaultsOnInsert: true,
            session
          }
        );

        await ArcadeScore.updateOne(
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
          { upsert: true, session }
        );

        await ArcadeScore.updateOne(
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
          { upsert: true, session }
        );

        await updateTournamentResult(room, session);
      }, {
        readConcern: { level: 'snapshot' },
        writeConcern: { w: 'majority' },
        readPreference: 'primary'
      });
      return;
    } catch (error) {
      const fixtureIndexConflict = room.tournament &&
        isTournamentFixtureDuplicateKeyError(error, room.tournament.matchId);
      if (!fixtureIndexConflict || attempt >= 2) throw error;
    } finally {
      await session.endSession();
    }
  }
}

module.exports = { isTournamentFixtureDuplicateKeyError, persistRoomResult };
