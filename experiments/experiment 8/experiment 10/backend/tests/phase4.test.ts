import assert from 'node:assert/strict';
import { io as ioClient, type Socket as ClientSocket } from 'socket.io-client';
import {
  checkPredictionEligibility,
  computeCurrentStreak,
  evaluatePredictionSettlement,
  rankLeaderboardEntries,
} from '../services/predictionService';

const BASE_URL = 'http://127.0.0.1:3000';
const FAKE_OBJECT_ID = '507f1f77bcf86cd799439011';

let passed = 0;
let failed = 0;

async function test(name: string, fn: () => void | Promise<void>) {
  try {
    await fn();
    console.log(`PASS  ${name}`);
    passed++;
  } catch (err) {
    console.error(`FAIL  ${name}`);
    console.error('      ', err instanceof Error ? err.message : err);
    failed++;
  }
}

function waitForEvent<T>(socket: ClientSocket, event: string, timeoutMs = 4000): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off(event, handler);
      reject(new Error(`Timed out waiting for socket event "${event}"`));
    }, timeoutMs);
    const handler = (payload: T) => {
      clearTimeout(timer);
      socket.off(event, handler);
      resolve(payload);
    };
    socket.on(event, handler);
  });
}

async function run() {
  console.log('\n=== Phase 4 Verification Suite ===\n');

  // ---------------- 1. Pure Prediction Eligibility & Deadline Tests ----------------
  const future = new Date(Date.now() + 60 * 60_000);
  const past = new Date(Date.now() - 60_000);

  await test('Eligibility: allows upcoming match with both teams before kickoff', () => {
    const res = checkPredictionEligibility({
      status: 'upcoming',
      scheduledStart: future,
      teamAId: 't1',
      teamBId: 't2',
    });
    assert.equal(res.allowed, true);
  });

  await test('Eligibility: blocks prediction at or after scheduled kickoff time', () => {
    const now = new Date();
    const resExact = checkPredictionEligibility(
      { status: 'upcoming', scheduledStart: now, teamAId: 't1', teamBId: 't2' },
      now
    );
    assert.equal(resExact.allowed, false);
    assert.equal(resExact.code, 'DEADLINE_PASSED');

    const resPast = checkPredictionEligibility({
      status: 'upcoming',
      scheduledStart: past,
      teamAId: 't1',
      teamBId: 't2',
    });
    assert.equal(resPast.allowed, false);
    assert.equal(resPast.code, 'DEADLINE_PASSED');
  });

  await test('Eligibility: blocks live, completed, walkover, cancelled, and TBD matches', () => {
    assert.equal(
      checkPredictionEligibility({ status: 'live', scheduledStart: future, teamAId: 't1', teamBId: 't2' }).code,
      'MATCH_STARTED'
    );
    assert.equal(
      checkPredictionEligibility({ status: 'completed', scheduledStart: future, teamAId: 't1', teamBId: 't2' }).code,
      'MATCH_FINISHED'
    );
    assert.equal(
      checkPredictionEligibility({ status: 'walkover', scheduledStart: future, teamAId: 't1', teamBId: 't2' }).code,
      'MATCH_FINISHED'
    );
    assert.equal(
      checkPredictionEligibility({ status: 'cancelled', scheduledStart: future, teamAId: 't1', teamBId: 't2' }).code,
      'MATCH_CANCELLED'
    );
    assert.equal(
      checkPredictionEligibility({ status: 'upcoming', scheduledStart: future, teamAId: 't1', teamBId: null }).code,
      'TEAMS_TBD'
    );
  });

  // ---------------- 2. Settlement Idempotency & Result Correction Tests ----------------
  await test('Settlement: awards full points for correct pick and 0 for wrong pick', () => {
    const won = evaluatePredictionSettlement(
      { selectedWinnerId: 'tA', outcome: 'pending', points: 0, settledWinnerId: null },
      'tA',
      35
    );
    assert.deepEqual(won, { outcome: 'won', points: 35, changed: true });

    const lost = evaluatePredictionSettlement(
      { selectedWinnerId: 'tB', outcome: 'pending', points: 0, settledWinnerId: null },
      'tA',
      35
    );
    assert.deepEqual(lost, { outcome: 'lost', points: 0, changed: true });
  });

  await test('Settlement: repeated result-processing is idempotent (changed = false)', () => {
    const repeatWon = evaluatePredictionSettlement(
      { selectedWinnerId: 'tA', outcome: 'won', points: 35, settledWinnerId: 'tA' },
      'tA',
      35
    );
    assert.equal(repeatWon.changed, false);
    assert.equal(repeatWon.points, 35);

    const repeatLost = evaluatePredictionSettlement(
      { selectedWinnerId: 'tB', outcome: 'lost', points: 0, settledWinnerId: 'tA' },
      'tA',
      35
    );
    assert.equal(repeatLost.changed, false);
    assert.equal(repeatLost.points, 0);
  });

  await test('Settlement: official result correction safely flips points both ways', () => {
    // Previously won (tA), corrected official winner is now tB -> 0 pts
    const flippedToLoss = evaluatePredictionSettlement(
      { selectedWinnerId: 'tA', outcome: 'won', points: 35, settledWinnerId: 'tA' },
      'tB',
      35
    );
    assert.deepEqual(flippedToLoss, { outcome: 'lost', points: 0, changed: true });

    // Previously lost (tB), corrected official winner is now tB -> +35 pts
    const flippedToWin = evaluatePredictionSettlement(
      { selectedWinnerId: 'tB', outcome: 'lost', points: 0, settledWinnerId: 'tA' },
      'tB',
      35
    );
    assert.deepEqual(flippedToWin, { outcome: 'won', points: 35, changed: true });
  });

  // ---------------- 3. Streak & Leaderboard Tie-Handling Tests ----------------
  await test('Streak: counts consecutive newest wins accurately', () => {
    assert.equal(computeCurrentStreak([]), 0);
    assert.equal(computeCurrentStreak(['lost', 'won', 'won']), 0);
    assert.equal(computeCurrentStreak(['won', 'won', 'won', 'lost', 'won']), 3);
  });

  await test('Leaderboard: applies standard competition ranking (1, 2, 2, 4) and tie-breaks cleanly', () => {
    const ranked = rankLeaderboardEntries([
      {
        userId: 'u4',
        name: 'Zara',
        rollNo: '04',
        branch: 'CSE',
        section: 'A',
        favoriteSport: 'Cricket',
        points: 50,
        predictionsMade: 3,
        settledPicks: 3,
        pendingPicks: 0,
        correctPicks: 2,
        accuracy: 67,
        streak: 1,
      },
      {
        userId: 'u2',
        name: 'Bhanu',
        rollNo: '02',
        branch: 'CSE',
        section: 'A',
        favoriteSport: 'Valorant',
        points: 70,
        predictionsMade: 3,
        settledPicks: 3,
        pendingPicks: 0,
        correctPicks: 2,
        accuracy: 67,
        streak: 2,
      },
      {
        userId: 'u3',
        name: 'Ananya',
        rollNo: '03',
        branch: 'CSE',
        section: 'A',
        favoriteSport: 'Badminton',
        points: 70,
        predictionsMade: 3,
        settledPicks: 3,
        pendingPicks: 0,
        correctPicks: 2,
        accuracy: 67,
        streak: 1,
      },
      {
        userId: 'u1',
        name: 'Kabir',
        rollNo: '01',
        branch: 'CSE',
        section: 'B',
        favoriteSport: 'Football',
        points: 100,
        predictionsMade: 3,
        settledPicks: 3,
        pendingPicks: 0,
        correctPicks: 3,
        accuracy: 100,
        streak: 3,
      },
    ]);

    assert.equal(ranked[0].name, 'Kabir');
    assert.equal(ranked[0].rank, 1);
    assert.equal(ranked[0].isTied, false);

    assert.equal(ranked[1].name, 'Ananya');
    assert.equal(ranked[1].rank, 2);
    assert.equal(ranked[1].isTied, true);

    assert.equal(ranked[2].name, 'Bhanu');
    assert.equal(ranked[2].rank, 2);
    assert.equal(ranked[2].isTied, true);

    assert.equal(ranked[3].name, 'Zara');
    assert.equal(ranked[3].rank, 4);
    assert.equal(ranked[3].isTied, false);
  });

  // ---------------- 4. Live HTTP Auth & Privacy Tests ----------------
  await test('Live API: /api/health responds 200', async () => {
    const res = await fetch(`${BASE_URL}/api/health`);
    assert.equal(res.status, 200);
    const data = (await res.json()) as { database?: string };
    assert.equal(data.database, 'connected');
  });

  await test('Live API: rejects unauthenticated predictions, edits, score updates, and corrections with 401', async () => {
    const r1 = await fetch(`${BASE_URL}/api/predictions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ matchId: FAKE_OBJECT_ID, selectedWinnerId: FAKE_OBJECT_ID }),
    });
    assert.equal(r1.status, 401);

    const r2 = await fetch(`${BASE_URL}/api/predictions/${FAKE_OBJECT_ID}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ selectedWinnerId: FAKE_OBJECT_ID }),
    });
    assert.equal(r2.status, 401);

    const r3 = await fetch(`${BASE_URL}/api/matches/${FAKE_OBJECT_ID}/score`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ scoreA: 99, scoreB: 0 }),
    });
    assert.equal(r3.status, 401);

    const r4 = await fetch(`${BASE_URL}/api/matches/${FAKE_OBJECT_ID}/correct`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ winnerTeamId: FAKE_OBJECT_ID, reason: 'Unauthorized attempt' }),
    });
    assert.equal(r4.status, 401);
  });

  await test('Live API: leaderboard exposes rankingRule and never leaks email or passwordHash', async () => {
    const res = await fetch(`${BASE_URL}/api/predictions/leaderboard`);
    assert.equal(res.status, 200);
    const data = (await res.json()) as {
      rankingRule?: string;
      leaderboard: Array<Record<string, unknown>>;
    };
    assert.ok(typeof data.rankingRule === 'string' && data.rankingRule.length > 10);
    for (const row of data.leaderboard) {
      assert.equal('passwordHash' in row, false, 'passwordHash leaked in leaderboard');
      assert.equal('email' in row, false, 'email leaked in leaderboard');
    }
  });

  // ---------------- 5. Live Socket.io Security & Two-Session Tests ----------------
  await test('Socket.io: rejects invalid JWT handshake', async () => {
    const badClient = ioClient(BASE_URL, {
      path: '/socket.io',
      transports: ['websocket', 'polling'],
      auth: { token: 'invalid.jwt.token' },
      reconnection: false,
      timeout: 4000,
    });
    try {
      const err = await waitForEvent<Error>(badClient, 'connect_error', 4000);
      assert.match(err.message, /Invalid|expired|authentication/i);
    } finally {
      badClient.disconnect();
    }
  });

  await test('Socket.io: two simultaneous sessions sync presence, reject client score writes, and recover after reconnect', async () => {
    const clientA = ioClient(BASE_URL, {
      path: '/socket.io',
      transports: ['websocket', 'polling'],
      reconnection: false,
    });
    const clientB = ioClient(BASE_URL, {
      path: '/socket.io',
      transports: ['websocket', 'polling'],
      reconnection: false,
    });

    try {
      const readyAPromise = waitForEvent<{
        authenticated: boolean;
        role: string;
        viewerCount: number;
      }>(clientA, 'connection:ready');
      const readyBPromise = waitForEvent<{
        authenticated: boolean;
        role: string;
        viewerCount: number;
      }>(clientB, 'connection:ready');

      const [readyA, readyB] = await Promise.all([readyAPromise, readyBPromise]);
      assert.equal(readyA.authenticated, false);
      assert.equal(readyA.role, 'viewer');
      assert.equal('email' in readyA, false);
      assert.equal('passwordHash' in readyA, false);
      assert.ok(readyA.viewerCount >= 1);
      assert.ok(readyB.viewerCount >= 2);

      // Both clients attempt unauthorized score/result mutations over Socket.io
      const unauthAPromise = waitForEvent<{ event: string; message: string }>(
        clientA,
        'error:unauthorized'
      );
      const unauthBPromise = waitForEvent<{ event: string; message: string }>(
        clientB,
        'error:unauthorized'
      );
      clientA.emit('score:update', { matchId: FAKE_OBJECT_ID, scoreA: 999 });
      clientB.emit('match:complete', { matchId: FAKE_OBJECT_ID, winnerTeamId: FAKE_OBJECT_ID });

      const [unauthA, unauthB] = await Promise.all([unauthAPromise, unauthBPromise]);
      assert.equal(unauthA.event, 'score:update');
      assert.equal(unauthB.event, 'match:complete');

      // Disconnect client B and ensure client A receives updated presence count
      const presenceAfterDisconnect = waitForEvent<{ viewerCount: number }>(
        clientA,
        'presence:count'
      );
      clientB.disconnect();
      const countAfterDisconnect = await presenceAfterDisconnect;
      assert.ok(countAfterDisconnect.viewerCount >= 1);

      // Reconnect client B and verify clean recovery
      const readyBReconnectPromise = waitForEvent<{ viewerCount: number }>(
        clientB,
        'connection:ready'
      );
      clientB.connect();
      const readyBReconnect = await readyBReconnectPromise;
      assert.ok(readyBReconnect.viewerCount >= 2);
    } finally {
      clientA.disconnect();
      clientB.disconnect();
    }
  });

  console.log(`\nSummary: ${passed} passed, ${failed} failed\n`);
  if (failed > 0) process.exit(1);
}

run().catch((err) => {
  console.error('Fatal test runner error:', err);
  process.exit(1);
});
