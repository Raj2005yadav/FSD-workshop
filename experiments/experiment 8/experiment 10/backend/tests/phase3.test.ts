import assert from 'node:assert/strict';
import {
  buildSeededSlotOrder,
  computeRoundRobinStandings,
  generateKnockoutPlan,
  generateRoundRobinPlan,
  nextPowerOfTwo,
  validateMatchTransition,
  validateScoreInput,
  type SeedTeamInput,
} from '../services/bracketService';
import { checkScheduleArrayConflicts, hasTimeOverlap } from '../services/scheduleGuard';

function makeTeams(count: number): SeedTeamInput[] {
  return Array.from({ length: count }, (_, idx) => ({
    id: `team-${idx + 1}`,
    name: `Squad ${idx + 1}`,
    shortName: `S${idx + 1}`,
    seed: idx + 1,
  }));
}

let passed = 0;
let failed = 0;

function test(name: string, fn: () => void): void {
  try {
    fn();
    passed++;
    console.log(`  PASS  ${name}`);
  } catch (err) {
    failed++;
    console.error(`  FAIL  ${name}`);
    console.error(`        ${err instanceof Error ? err.message : String(err)}`);
  }
}

async function asyncTest(name: string, fn: () => Promise<void>): Promise<void> {
  try {
    await fn();
    passed++;
    console.log(`  PASS  ${name}`);
  } catch (err) {
    failed++;
    console.error(`  FAIL  ${name}`);
    console.error(`        ${err instanceof Error ? err.message : String(err)}`);
  }
}

async function main() {
  console.log('\n=== BracketBuzz Phase 3 Automated Test Suite ===\n');

  const START = new Date('2026-12-27T09:00:00.000Z');
  const TEAM_COUNTS = [2, 3, 4, 5, 7, 8];

  // 1. Utility math checks
  test('nextPowerOfTwo calculates exact bracket sizes', () => {
    assert.equal(nextPowerOfTwo(2), 2);
    assert.equal(nextPowerOfTwo(3), 4);
    assert.equal(nextPowerOfTwo(4), 4);
    assert.equal(nextPowerOfTwo(5), 8);
    assert.equal(nextPowerOfTwo(7), 8);
    assert.equal(nextPowerOfTwo(8), 8);
    assert.equal(nextPowerOfTwo(9), 16);
  });

  test('buildSeededSlotOrder produces standard balanced seeding', () => {
    assert.deepEqual(buildSeededSlotOrder(2), [1, 2]);
    assert.deepEqual(buildSeededSlotOrder(4), [1, 4, 2, 3]);
    assert.deepEqual(buildSeededSlotOrder(8), [1, 8, 4, 5, 2, 7, 3, 6]);
  });

  // 2. Knockout bracket tests for 2, 3, 4, 5, 7, 8 teams
  console.log('\n-- Single-Elimination Knockout Tests --');
  for (const count of TEAM_COUNTS) {
    test(`Knockout (${count} teams): bracket size, byes, no fake matches, valid links, zero clashes`, () => {
      const teams = makeTeams(count);
      const plan = generateKnockoutPlan(teams, {
        startDate: START,
        matchDurationMinutes: 60,
        breakMinutes: 15,
        venue: 'ABES Main Ground',
      });

      const expectedSize = nextPowerOfTwo(count);
      const expectedByes = expectedSize - count;

      assert.equal(plan.teamCount, count);
      assert.equal(plan.bracketSize, expectedSize);
      assert.equal(plan.totalRounds, Math.log2(expectedSize));
      assert.equal(plan.byeCount, expectedByes);
      assert.equal(plan.byes.length, expectedByes);

      // CRITICAL: Single-elimination with n teams has EXACTLY n - 1 playable matches (no fake bye matches)
      assert.equal(plan.matches.length, count - 1);

      const codeSet = new Set<string>();
      const byCode = new Map(plan.matches.map((m) => [m.code, m]));

      // Verify zero duplicate codes, zero self-matches, valid final convergence
      let finalCount = 0;
      for (const m of plan.matches) {
        assert.equal(codeSet.has(m.code), false, `Duplicate match code ${m.code}`);
        codeSet.add(m.code);

        if (m.teamA.teamId && m.teamB.teamId) {
          assert.notEqual(m.teamA.teamId, m.teamB.teamId, `Self-match in ${m.code}`);
        }

        if (m.round === 'Final') {
          finalCount++;
          assert.equal(m.nextMatchCode, null);
        } else {
          assert.ok(m.nextMatchCode, `${m.code} must link to a next match`);
          assert.ok(byCode.has(m.nextMatchCode), `${m.code} links to missing ${m.nextMatchCode}`);
          assert.ok(m.nextMatchSide === 'teamA' || m.nextMatchSide === 'teamB');
        }
      }
      assert.equal(finalCount, 1, 'Must have exactly 1 Final');

      // Verify every team appears EXACTLY ONCE across initial match slots (playable + byes directly placed)
      const placedTeams: string[] = [];
      for (const m of plan.matches) {
        if (m.teamA.teamId) placedTeams.push(m.teamA.teamId);
        if (m.teamB.teamId) placedTeams.push(m.teamB.teamId);
      }
      assert.equal(placedTeams.length, count, 'Every team must be placed exactly once');
      assert.equal(new Set(placedTeams).size, count, 'No team may appear twice in initial draw');

      // Verify bye teams are actually sitting in their target match slot
      for (const bye of plan.byes) {
        const target = byCode.get(bye.targetMatchCode);
        assert.ok(target, `Bye target match ${bye.targetMatchCode} missing`);
        assert.ok(
          target.teamA.teamId === bye.teamId || target.teamB.teamId === bye.teamId,
          `Bye team ${bye.name} was not placed directly in ${bye.targetMatchCode}`
        );
      }

      // Zero schedule overlaps
      assert.equal(plan.conflicts.length, 0, 'Generated knockout schedule must have zero conflicts');

      // Simulate playing every match round-by-round to confirm winner advancement crowns a champion
      const sim = new Map(
        plan.matches.map((m) => [
          m.code,
          { ...m, teamA: { ...m.teamA }, teamB: { ...m.teamB } },
        ])
      );
      const ordered = [...plan.matches].sort(
        (a, b) => a.roundNumber - b.roundNumber || a.bracketSlot - b.bracketSlot
      );
      let champion: string | null = null;
      for (const ref of ordered) {
        const m = sim.get(ref.code)!;
        assert.ok(m.teamA.teamId && m.teamB.teamId, `Match ${m.code} missing participant during sim`);
        assert.notEqual(m.teamA.teamId, m.teamB.teamId, `Self-match during sim in ${m.code}`);
        const winner = m.teamA; // always advance teamA deterministically
        if (m.nextMatchCode && m.nextMatchSide) {
          const next = sim.get(m.nextMatchCode)!;
          next[m.nextMatchSide] = winner;
        } else {
          champion = winner.teamId;
        }
      }
      assert.ok(champion, 'Simulation must crown a single champion');
    });
  }

  // 3. Round-Robin tests for 2, 3, 4, 5, 7, 8 teams
  console.log('\n-- Round-Robin Circle-Method Tests --');
  for (const count of TEAM_COUNTS) {
    test(`Round-Robin (${count} teams): n*(n-1)/2 unique pairings, no self-match, 1 game/round max`, () => {
      const teams = makeTeams(count);
      const plan = generateRoundRobinPlan(teams, {
        startDate: START,
        matchDurationMinutes: 45,
        breakMinutes: 15,
        venue: 'Esports Lab 2',
      });

      const expectedMatches = (count * (count - 1)) / 2;
      assert.equal(plan.matches.length, expectedMatches);
      assert.equal(plan.totalRounds, count % 2 === 0 ? count - 1 : count);
      assert.equal(plan.byeCount, count % 2 === 1 ? 1 : 0);

      const seenPairs = new Set<string>();
      const roundTeams = new Map<number, Set<string>>();

      for (const m of plan.matches) {
        assert.ok(m.teamA.teamId && m.teamB.teamId);
        assert.notEqual(m.teamA.teamId, m.teamB.teamId, `Self-match in ${m.code}`);

        const pairKey = [m.teamA.teamId, m.teamB.teamId].sort().join('::');
        assert.equal(seenPairs.has(pairKey), false, `Duplicate pairing ${pairKey}`);
        seenPairs.add(pairKey);

        if (!roundTeams.has(m.roundNumber)) roundTeams.set(m.roundNumber, new Set());
        const set = roundTeams.get(m.roundNumber)!;
        assert.equal(set.has(m.teamA.teamId), false, `${m.teamA.name} plays twice in round ${m.roundNumber}`);
        assert.equal(set.has(m.teamB.teamId), false, `${m.teamB.name} plays twice in round ${m.roundNumber}`);
        set.add(m.teamA.teamId);
        set.add(m.teamB.teamId);
      }

      assert.equal(seenPairs.size, expectedMatches);
      if (count % 2 === 1) {
        assert.equal(plan.byes.length, count, 'Odd round-robin must give each team exactly 1 rest bye');
      }
      assert.equal(plan.conflicts.length, 0, 'Generated round-robin schedule must have zero conflicts');
    });
  }

  // 4. Standings computation test
  console.log('\n-- Standings & Validation Tests --');
  test('computeRoundRobinStandings calculates P/W/D/L/Diff/Pts accurately', () => {
    const standings = computeRoundRobinStandings(
      [
        { id: 'a', name: 'Alpha', shortName: 'ALP', department: 'CSE', status: 'approved' },
        { id: 'b', name: 'Beta', shortName: 'BET', department: 'IT', status: 'approved' },
        { id: 'c', name: 'Gamma', shortName: 'GAM', department: 'ECE', status: 'approved' },
        { id: 'p', name: 'Pending', shortName: 'PEN', department: 'ME', status: 'pending' },
      ],
      [
        {
          status: 'completed',
          winnerTeamId: 'a',
          teamA: { teamId: 'a', score: 3 },
          teamB: { teamId: 'b', score: 1 },
        },
        {
          status: 'completed',
          winnerTeamId: null,
          teamA: { teamId: 'b', score: 2 },
          teamB: { teamId: 'c', score: 2 },
        },
      ]
    );
    assert.equal(standings.length, 3, 'Pending teams must be excluded from standings');
    assert.equal(standings[0].teamId, 'a');
    assert.equal(standings[0].points, 3);
    assert.equal(standings[0].diff, 2);
    assert.equal(standings[1].teamId, 'c');
    assert.equal(standings[1].points, 1);
    assert.equal(standings[1].diff, 0);
    assert.equal(standings[2].teamId, 'b');
    assert.equal(standings[2].points, 1);
    assert.equal(standings[2].diff, -2);
  });

  test('Duplicate team IDs, duplicate names, and <2 teams are rejected', () => {
    assert.throws(() => generateKnockoutPlan([makeTeams(1)[0]], { startDate: START, venue: 'G' }));
    assert.throws(() =>
      generateKnockoutPlan(
        [
          { id: 'x', name: 'Team One', shortName: 'T1' },
          { id: 'x', name: 'Team Two', shortName: 'T2' },
        ],
        { startDate: START, venue: 'G' }
      )
    );
    assert.throws(() =>
      generateRoundRobinPlan(
        [
          { id: 'a', name: 'Alpha', shortName: 'ALP' },
          { id: 'b', name: 'alpha', shortName: 'AL2' },
        ],
        { startDate: START, venue: 'G' }
      )
    );
  });

  // 5. Schedule Guard tests
  console.log('\n-- Schedule Guard Tests --');
  test('hasTimeOverlap detects overlap accurately and allows back-to-back slots', () => {
    const t0 = new Date('2026-12-27T10:00:00.000Z');
    const t30 = new Date('2026-12-27T10:30:00.000Z');
    const t60 = new Date('2026-12-27T11:00:00.000Z');
    assert.equal(hasTimeOverlap(t0, 60, t30, 60), true);
    assert.equal(hasTimeOverlap(t0, 60, t60, 60), false);
  });

  test('checkScheduleArrayConflicts flags overlapping team slots as errors and venue clashes as warnings', () => {
    const conflicts = checkScheduleArrayConflicts([
      {
        code: 'M1',
        teamIds: ['t1', 't2'],
        teamNames: { t1: 'Team 1', t2: 'Team 2' },
        scheduledStart: new Date('2026-12-27T10:00:00.000Z'),
        durationMinutes: 60,
        venue: 'Ground A',
      },
      {
        code: 'M2',
        teamIds: ['t1', 't3'],
        teamNames: { t1: 'Team 1', t3: 'Team 3' },
        scheduledStart: new Date('2026-12-27T10:30:00.000Z'),
        durationMinutes: 60,
        venue: 'Ground B',
      },
      {
        code: 'M3',
        teamIds: ['t4', 't5'],
        teamNames: { t4: 'Team 4', t5: 'Team 5' },
        scheduledStart: new Date('2026-12-27T10:15:00.000Z'),
        durationMinutes: 60,
        venue: 'ground a',
      },
    ]);

    assert.equal(conflicts.filter((c) => c.type === 'team_overlap' && c.severity === 'error').length, 1);
    assert.equal(conflicts.filter((c) => c.type === 'venue_overlap' && c.severity === 'warning').length, 1);
  });

  // 6. Match state transition & score validation
  console.log('\n-- Match State & Score Validation Tests --');
  test('Valid transitions succeed and completed/walkover locks reject edits', () => {
    validateMatchTransition('upcoming', 'live');
    validateMatchTransition('upcoming', 'completed');
    validateMatchTransition('live', 'completed');
    validateMatchTransition('live', 'walkover');

    assert.throws(() => validateMatchTransition('completed', 'live'));
    assert.throws(() => validateMatchTransition('completed', 'upcoming'));
    assert.throws(() => validateMatchTransition('walkover', 'completed'));
  });

  test('Negative and non-finite scores are rejected', () => {
    validateScoreInput(0, 12);
    assert.throws(() => validateScoreInput(-1, 5));
    assert.throws(() => validateScoreInput(5, -2));
    assert.throws(() => validateScoreInput(Number.NaN, 0));
  });

  // 7. Live HTTP permission & validation checks against port 3000 (non-mutating)
  console.log('\n-- HTTP Permission & Route Checks (127.0.0.1:3000) --');
  const baseUrl = 'http://127.0.0.1:3000/api';
  let serverReachable = false;
  try {
    const h = await fetch(`${baseUrl}/health`);
    serverReachable = h.ok;
  } catch {
    serverReachable = false;
  }

  if (serverReachable) {
    await asyncTest('GET /api/health returns 200 connected', async () => {
      const res = await fetch(`${baseUrl}/health`);
      assert.equal(res.status, 200);
      const body = (await res.json()) as { database?: string };
      assert.equal(body.database, 'connected');
    });

    await asyncTest('POST /api/tournaments/:id/generate-bracket rejects unauthenticated with 401', async () => {
      const res = await fetch(`${baseUrl}/tournaments/507f1f77bcf86cd799439011/generate-bracket`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      assert.equal(res.status, 401);
    });

    await asyncTest('POST /api/matches/check-conflicts rejects unauthenticated with 401', async () => {
      const res = await fetch(`${baseUrl}/matches/check-conflicts`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ scheduledStart: START.toISOString(), venue: 'Ground A' }),
      });
      assert.equal(res.status, 401);
    });

    await asyncTest('PATCH /api/matches/:id rejects unauthenticated with 401', async () => {
      const res = await fetch(`${baseUrl}/matches/507f1f77bcf86cd799439011`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ venue: 'Ground B' }),
      });
      assert.equal(res.status, 401);
    });

    await asyncTest('GET /api/tournaments/:id/standings rejects invalid ObjectId with 400', async () => {
      const res = await fetch(`${baseUrl}/tournaments/not-an-id/standings`);
      assert.equal(res.status, 400);
    });
  } else {
    console.log('  SKIP  HTTP checks (server on port 3000 not reachable yet)');
  }

  console.log(`\nSummary: ${passed} passed, ${failed} failed\n`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
