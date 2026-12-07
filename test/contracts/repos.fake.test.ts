// Runs the shared C5 repository contract suite against the in-memory fakes (test/fakes/repos.ts).
// Step 03b runs the same suite against the real repositories.
import { FakeWallClock } from '../fakes/clock';
import { createInMemoryRepos } from '../fakes/repos';
import { describeRepoContract } from './repos.contract';

describeRepoContract('in-memory fakes', () => {
  const wallClock = new FakeWallClock();
  return { repos: createInMemoryRepos({ wallClock }), wallClock };
});
