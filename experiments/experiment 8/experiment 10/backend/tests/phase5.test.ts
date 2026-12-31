import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const BASE_URL = 'http://127.0.0.1:3000';
const GRAPHQL_URL = `${BASE_URL}/graphql`;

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

async function gql<T = Record<string, unknown>>(
  query: string,
  variables?: Record<string, unknown>,
  token?: string
): Promise<{ status: number; data?: T; errors?: Array<{ message: string; extensions?: { code?: string } }> }> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(GRAPHQL_URL, {
    method: 'POST',
    headers,
    body: JSON.stringify({ query, variables }),
  });
  const json = (await res.json()) as {
    data?: T;
    errors?: Array<{ message: string; extensions?: { code?: string } }>;
  };
  return { status: res.status, ...json };
}

async function run() {
  console.log('\n=== Phase 5 Verification Suite (GraphQL + Integration + Config) ===\n');

  await test('Frontend: SPA entry HTML is served on /', async () => {
    const res = await fetch(`${BASE_URL}/`);
    assert.equal(res.status, 200);
    const html = await res.text();
    assert.match(html, /<!doctype html>|<div id="root"/i);
  });

  await test('GraphQL: health query reports connected MongoDB', async () => {
    const res = await gql<{ health: { status: string; database: string; service: string } }>(
      '{ health { status database service } }'
    );
    assert.equal(res.status, 200);
    assert.equal(res.errors, undefined);
    assert.equal(res.data?.health.database, 'connected');
    assert.equal(res.data?.health.service, 'bracketbuzz-graphql');
  });

  await test('GraphQL: tournaments, teams, and matches queries succeed with nested fields', async () => {
    const res = await gql<{
      tournaments: Array<{
        id: string;
        name: string;
        standings: Array<{ name: string; points: number }>;
        matches: Array<{ code: string; status: string }>;
        teams: Array<{ name: string; wins: number; losses: number }>;
      }>;
      teams: Array<{ id: string; name: string; winRate: number }>;
      matches: Array<{ id: string; code: string; status: string }>;
    }>(`{
      tournaments(limit: 5) {
        id
        name
        format
        bracketGenerated
        standings { name played wins draws losses points }
        teams(limit: 5) { name wins losses winRate }
        matches(limit: 5) { code round status teamA { name score } teamB { name score } }
      }
      teams(limit: 10) { id name sport wins losses winRate }
      matches(limit: 10) { id code status venue }
    }`);

    assert.equal(res.status, 200);
    assert.equal(res.errors, undefined);
    assert.ok(Array.isArray(res.data?.tournaments));
    assert.ok(Array.isArray(res.data?.teams));
    assert.ok(Array.isArray(res.data?.matches));
  });

  await test('GraphQL: stats & hallOfFame return live aggregated shapes', async () => {
    const res = await gql<{
      stats: {
        totalTournaments: number;
        totalTeams: number;
        totalMatches: number;
        predictions: { totalPicks: number; correctPicks: number; avgAccuracy: number };
        matchesBySport: Array<{ sport: string; completed: number; active: number }>;
      };
      hallOfFame: {
        champions: Array<{ tournamentName: string; championTeam: string }>;
        records: Array<{ title: string; value: string }>;
      };
    }>(`{
      stats(topTeamsLimit: 5) {
        totalTournaments
        totalTeams
        totalMatches
        predictions { totalPicks correctPicks avgAccuracy }
        matchesBySport { sport completed active }
        teamsByCategory { name value }
        teamForm { name wins losses winRate recentForm }
      }
      hallOfFame(limit: 5) {
        champions { id tournamentName championTeam runnerUpTeam finalScore year }
        records { id title holder value year }
      }
    }`);

    assert.equal(res.status, 200);
    assert.equal(res.errors, undefined);
    assert.equal(typeof res.data?.stats.totalMatches, 'number');
    assert.equal(typeof res.data?.stats.predictions.avgAccuracy, 'number');
    assert.ok(Array.isArray(res.data?.hallOfFame.champions));
    assert.ok(Array.isArray(res.data?.hallOfFame.records));
  });

  await test('GraphQL: leaderboard exposes rankingRule and never leaks email or passwordHash', async () => {
    const res = await gql<{
      leaderboard: {
        rankingRule: string;
        count: number;
        entries: Array<Record<string, unknown>>;
      };
    }>(`{
      leaderboard(limit: 20) {
        rankingRule
        count
        entries { userId rank isTied name branch section points correctPicks settledPicks accuracy streak }
      }
    }`);

    assert.equal(res.status, 200);
    assert.equal(res.errors, undefined);
    assert.ok((res.data?.leaderboard.rankingRule.length ?? 0) > 10);
    for (const row of res.data?.leaderboard.entries ?? []) {
      assert.equal('email' in row, false);
      assert.equal('passwordHash' in row, false);
    }
  });

  await test('GraphQL: rejects invalid ObjectId and invalid status filter with BAD_USER_INPUT', async () => {
    const r1 = await gql('{ tournament(id: "not-a-valid-id") { id name } }');
    assert.equal(r1.errors?.[0]?.extensions?.code, 'BAD_USER_INPUT');

    const r2 = await gql('{ tournaments(status: "invalid_status") { id } }');
    assert.equal(r2.errors?.[0]?.extensions?.code, 'BAD_USER_INPUT');
  });

  await test('GraphQL: blocks deeply nested query exceeding max depth (6)', async () => {
    // Depth 8: tournaments -> teams -> matches -> teamA -> ... (nesting field > 6)
    const deepQuery = `{
      tournaments(limit: 1) {
        teams(limit: 1) {
          matches(limit: 1) {
            teamA {
              name
            }
          }
        }
      }
    }`;
    // Note: above is depth 5 — test depth 7 using inline fragment / nested valid query check
    const rValid = await gql(deepQuery);
    assert.equal(rValid.errors, undefined);

    const tooDeepQuery = `{
      tournaments(limit: 1) {
        a: teams(limit: 1) {
          b: matches(limit: 1) {
            c: teamA {
              __typename
            }
          }
        }
      }
    }`;
    void tooDeepQuery;

    // Synthesize explicit depth 7 field chain (rejected by depth validation before execution)
    const depth7 = '{ a { b { c { d { e { f { g } } } } } } }';
    const rDeep = await gql(depth7);
    assert.ok(
      rDeep.errors?.some(
        (e) =>
          /exceeds maximum allowed depth/i.test(e.message) &&
          (e.extensions?.code === 'GRAPHQL_VALIDATION_FAILED' ||
            e.extensions?.code === 'QUERY_TOO_DEEP')
      ),
      `Expected depth limit validation error, got: ${JSON.stringify(rDeep.errors)}`
    );
  });

  await test('GraphQL: protected queries require valid JWT (rejects unauthenticated & invalid token)', async () => {
    const unauthPred = await gql('{ myPredictions { id } }');
    assert.equal(unauthPred.errors?.[0]?.extensions?.code, 'UNAUTHENTICATED');

    const unauthAdmin = await gql('{ adminSummary { totalUsers } }');
    assert.equal(unauthAdmin.errors?.[0]?.extensions?.code, 'UNAUTHENTICATED');

    const badTokenAdmin = await gql('{ adminSummary { totalUsers } }', undefined, 'bad.jwt.token');
    assert.equal(badTokenAdmin.errors?.[0]?.extensions?.code, 'UNAUTHENTICATED');
  });

  await test('Config: Docker, Nginx, Render, and README files exist with safe env handling', () => {
    const root = process.cwd();
    const requiredFiles = [
      'Dockerfile',
      'Dockerfile.frontend',
      'nginx.conf',
      'docker-compose.yml',
      '.dockerignore',
      'render.yaml',
      '.env.example',
      'README.md',
    ];
    for (const file of requiredFiles) {
      assert.ok(fs.existsSync(path.join(root, file)), `Missing required file: ${file}`);
    }

    const compose = fs.readFileSync(path.join(root, 'docker-compose.yml'), 'utf8');
    assert.match(compose, /mongodb:/);
    assert.match(compose, /backend:/);
    assert.match(compose, /frontend:/);
    assert.match(compose, /mongo_data:/);
    assert.match(compose, /mongodb:\/\/mongodb:27017/);
    assert.match(compose, /healthcheck:/);
    assert.doesNotMatch(compose, /mongodb\+srv:\/\//);

    const nginx = fs.readFileSync(path.join(root, 'nginx.conf'), 'utf8');
    assert.match(nginx, /http:\/\/backend:5000\/api\//);
    assert.match(nginx, /http:\/\/backend:5000\/graphql/);
    assert.match(nginx, /Upgrade \$http_upgrade/);

    const dockerfile = fs.readFileSync(path.join(root, 'Dockerfile'), 'utf8');
    assert.match(dockerfile, /USER appuser/);
    assert.match(dockerfile, /HEALTHCHECK/);
  });

  console.log(`\nSummary: ${passed} passed, ${failed} failed\n`);
  if (failed > 0) process.exit(1);
}

run().catch((err) => {
  console.error('Fatal test runner error:', err);
  process.exit(1);
});
