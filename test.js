// Automated tests for GameShelf. Run with: npm test
// This file starts its own temporary server and database, then cleans them up.
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

const PORT = 3137;
const BASE = `http://127.0.0.1:${PORT}`;
const DB_FILE = path.join(__dirname, 'test-games.db');
const serverProcess = spawn(process.execPath, ['server.js'], {
  cwd: __dirname,
  env: { ...process.env, PORT: String(PORT), DB_FILE },
  stdio: 'ignore'
});

let passed = 0;
let failed = 0;
const expect = (condition, message) => { if (!condition) throw new Error(message); };
const call = (url, options = {}) => fetch(BASE + url, options);
const goodGame = { title: 'Automated Test Game', genre: 'Puzzle', platform: 'PC', year: 2020, rating: 7, notes: 'Created by automated test.' };
const post = (game) => call('/api/games', {
  method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(game)
});

async function check(name, action) {
  try { await action(); passed++; console.log(`PASS: ${name}`); }
  catch (error) { failed++; console.log(`FAIL: ${name} - ${error.message}`); }
}

async function waitForServer() {
  for (let attempt = 0; attempt < 50; attempt++) {
    try { const response = await call('/api/games'); if (response.ok) return; }
    catch (error) { /* Server is still starting. */ }
    await new Promise(resolve => setTimeout(resolve, 200));
  }
  throw new Error('The test server did not start.');
}

async function runTests() {
  let testGameId;
  await waitForServer();

  await check('GET returns the starter game list', async () => {
    const response = await call('/api/games'); const games = await response.json();
    expect(response.status === 200, `status ${response.status}`);
    expect(Array.isArray(games) && games.length === 5, 'expected five starter games');
  });
  await check('Search finds Minecraft', async () => {
    const games = await (await call('/api/games?q=minecraft')).json();
    expect(games.length === 1 && games[0].title === 'Minecraft', 'Minecraft not found');
  });
  await check('Search checks notes as well as titles', async () => {
    const games = await (await call('/api/games?q=atmosphere')).json();
    expect(games.some(game => game.title === 'Hollow Knight'), 'notes search did not find Hollow Knight');
  });
  await check('Genre filter returns only RPG games', async () => {
    const games = await (await call('/api/games?genre=RPG')).json();
    expect(games.length > 0 && games.every(game => game.genre === 'RPG'), 'incorrect genre results');
  });
  await check('Platform filter returns only PC games', async () => {
    const games = await (await call('/api/games?platform=PC')).json();
    expect(games.length > 0 && games.every(game => game.platform === 'PC'), 'incorrect platform results');
  });
  await check('Minimum rating filter works', async () => {
    const games = await (await call('/api/games?minRating=9')).json();
    expect(games.length > 0 && games.every(game => game.rating >= 9), 'rating filter returned a low rating');
  });
  await check('Favourites filter works', async () => {
    const games = await (await call('/api/games?favourite=1')).json();
    expect(games.length === 2 && games.every(game => game.favourite === 1), 'incorrect favourite results');
  });
  await check('Sort by rating puts highest first', async () => {
    const games = await (await call('/api/games?sort=rating')).json();
    expect(games.every((game, i) => i === 0 || games[i - 1].rating >= game.rating), 'rating sort is incorrect');
  });
  await check('Unknown sort safely uses default order', async () => {
    const response = await call('/api/games?sort=constructor');
    expect(response.status === 200 && Array.isArray(await response.json()), 'unknown sort caused an error');
  });
  await check('Invalid genre filter is rejected', async () => {
    const response = await call('/api/games?genre=MadeUp');
    expect(response.status === 400, `status ${response.status}`);
  });
  await check('Invalid minimum rating is rejected', async () => {
    const response = await call('/api/games?minRating=99');
    expect(response.status === 400, `status ${response.status}`);
  });
  await check('A valid game can be created', async () => {
    const response = await post(goodGame); const game = await response.json();
    expect(response.status === 201, `status ${response.status}`);
    expect(Number.isInteger(game.id) && game.title === goodGame.title, 'new game data is incorrect');
    testGameId = game.id;
  });
  await check('A blank title is rejected', async () => {
    const response = await post({ ...goodGame, title: '   ' });
    expect(response.status === 400, `status ${response.status}`);
  });
  await check('A rating above 10 is rejected', async () => {
    const response = await post({ ...goodGame, rating: 15 });
    expect(response.status === 400, `status ${response.status}`);
  });
  await check('An unrealistic year is rejected', async () => {
    const response = await post({ ...goodGame, year: 1800 });
    expect(response.status === 400, `status ${response.status}`);
  });
  await check('An invalid genre is rejected', async () => {
    const response = await post({ ...goodGame, genre: 'MadeUp' });
    expect(response.status === 400, `status ${response.status}`);
  });
  await check('Notes longer than 300 characters are rejected', async () => {
    const response = await post({ ...goodGame, notes: 'x'.repeat(301) });
    expect(response.status === 400, `status ${response.status}`);
  });
  await check('SQL-looking title is stored as ordinary text', async () => {
    const title = "x'); DROP TABLE games; --";
    const response = await post({ ...goodGame, title }); const game = await response.json();
    expect(response.status === 201 && game.title === title, 'SQL-looking title was not saved as text');
    const listResponse = await call('/api/games');
    expect(listResponse.status === 200, 'games table was damaged');
    await call(`/api/games/${game.id}`, { method: 'DELETE' });
  });
  await check('Favourite can be switched on and off', async () => {
    const first = await (await call(`/api/games/${testGameId}/favourite`, { method: 'PUT' })).json();
    const second = await (await call(`/api/games/${testGameId}/favourite`, { method: 'PUT' })).json();
    expect(first.favourite === 1 && second.favourite === 0, 'favourite did not toggle');
  });
  await check('A game can be deleted', async () => {
    const response = await call(`/api/games/${testGameId}`, { method: 'DELETE' });
    expect(response.status === 204, `status ${response.status}`);
    testGameId = null;
  });
  await check('Deleting a missing game returns 404', async () => {
    const response = await call('/api/games/999999', { method: 'DELETE' });
    expect(response.status === 404, `status ${response.status}`);
  });
  await check('Missing game favourite update returns 404', async () => {
    const response = await call('/api/games/999999/favourite', { method: 'PUT' });
    expect(response.status === 404, `status ${response.status}`);
  });

  console.log(`\n${passed} passed, ${failed} failed`);
  if (failed) process.exitCode = 1;
}

runTests().catch(error => { console.error('Test runner stopped:', error); process.exitCode = 1; }).finally(() => {
  serverProcess.kill();
  setTimeout(() => {
    for (const suffix of ['', '-shm', '-wal']) {
      try { fs.unlinkSync(DB_FILE + suffix); } catch (error) { /* File may not exist. */ }
    }
  }, 300);
});
