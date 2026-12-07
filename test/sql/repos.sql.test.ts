// Runs the shared C5 repository contract suite against the real repositories, over better-sqlite3
// with the app's migration SQL (PLAN §14.3).
import { createRepos } from '@/db/repos';
import { FakeWallClock } from '../fakes/clock';
import { describeRepoContract } from '../contracts/repos.contract';
import { betterSqliteDriver } from './driver';
import { openMigratedDb } from './migrate';

describeRepoContract('SQL repositories (better-sqlite3)', () => {
  const wallClock = new FakeWallClock();
  const db = openMigratedDb();
  return { repos: createRepos(betterSqliteDriver(db), wallClock), wallClock, close: () => void db.close() };
});
