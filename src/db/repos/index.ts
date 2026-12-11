// Builds every repository over one SqlDriver, sharing one write queue (PLAN §6.7).
import type { WallClock } from '@/engine/ports';
import type { SqlDriver } from '../driver';
import * as familiarity from '../queries/familiarity';
import { history } from '../queries/history';
import { bestScore, previousBest } from '../queries/records';
import { misses, resultsSummary, slowest, timeHistogram } from '../queries/results';
import type { QueriesRepo, Repos } from '../types';
import { SerialWriteQueue } from '../writeQueue';
import { createAttemptsRepo } from './attempts';
import { createBackupRepo } from './backup';
import { createCardsRepo } from './cards';
import { createGamesRepo } from './games';
import { createProfilesRepo } from './profiles';
import { createSettingsRepo } from './settings';

export function createQueries(db: SqlDriver): QueriesRepo {
  return {
    resultsSummary: (gameId) => resultsSummary(db, gameId),
    timeHistogram: (gameId, binMs, lastBin) => timeHistogram(db, gameId, binMs, lastBin),
    slowest: (gameId) => slowest(db, gameId),
    misses: (gameId) => misses(db, gameId),
    previousBest: (p, k, g) => previousBest(db, p, k, g),
    bestScore: (p, k) => bestScore(db, p, k),
    history: (p, mode) => history(db, p, mode),
    lifetimeTotals: (p) => familiarity.lifetimeTotals(db, p),
    familiarity: (p, op) => familiarity.familiarity(db, p, op),
    factRows: (p, op) => familiarity.factRows(db, p, op),
    paceRows: (p, op) => familiarity.paceRows(db, p, op),
  };
}

export function createRepos(db: SqlDriver, wallClock: WallClock): Repos {
  const writeQueue = new SerialWriteQueue();
  return {
    profiles: createProfilesRepo(db, writeQueue, wallClock),
    cards: createCardsRepo(db, writeQueue, wallClock),
    games: createGamesRepo(db, writeQueue, wallClock),
    attempts: createAttemptsRepo(db, writeQueue, wallClock),
    settings: createSettingsRepo(db, writeQueue),
    queries: createQueries(db),
    backup: createBackupRepo(db, writeQueue),
    writeQueue,
  };
}
