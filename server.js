// GameShelf server: handles browser requests and stores games in SQLite.
const express = require('express');
const path = require('path');
const Database = require('better-sqlite3');

const app = express();
const databaseFile = process.env.DB_FILE || path.join(__dirname, 'games.db');
const db = new Database(databaseFile);

app.use(express.json({ limit: '10kb' }));
app.use(express.static(path.join(__dirname, 'public')));

// Create the table when the database is first opened.
db.exec(`
  CREATE TABLE IF NOT EXISTS games (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    genre TEXT NOT NULL,
    platform TEXT NOT NULL,
    year INTEGER NOT NULL,
    rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 10),
    notes TEXT NOT NULL DEFAULT '',
    favourite INTEGER NOT NULL DEFAULT 0 CHECK (favourite IN (0, 1))
  )
`);

// Add the cover column to older databases without deleting existing games.
const columns = db.prepare('PRAGMA table_info(games)').all();
if (!columns.some(column => column.name === 'cover')) {
  db.prepare("ALTER TABLE games ADD COLUMN cover TEXT NOT NULL DEFAULT ''").run();
}

const GENRES = ['Action', 'Platformer', 'RPG', 'Sandbox', 'Racing', 'Sports', 'Puzzle', 'Shooter', 'Strategy', 'Horror'];
const PLATFORMS = ['PC', 'PS5', 'Xbox', 'Switch', 'Mobile'];
const SORTS = {
  title: 'title COLLATE NOCASE ASC',
  rating: 'rating DESC, title COLLATE NOCASE ASC',
  year: 'year DESC, title COLLATE NOCASE ASC',
  newest: 'id DESC'
};

// Add starter records only when the database is empty.
if (db.prepare('SELECT COUNT(*) AS count FROM games').get().count === 0) {
  const insert = db.prepare('INSERT INTO games (title, genre, platform, year, rating, notes, favourite) VALUES (?, ?, ?, ?, ?, ?, ?)');
  const starterGames = [
    ['Hollow Knight', 'Platformer', 'PC', 2017, 10, 'Tough but fair. Amazing atmosphere.', 1],
    ['Minecraft', 'Sandbox', 'PC', 2011, 9, 'Built a huge base with friends.', 0],
    ['Mario Kart 8 Deluxe', 'Racing', 'Switch', 2017, 8, 'Best with four players.', 0],
    ['The Witcher 3', 'RPG', 'PC', 2015, 10, 'Side quests are better than most main stories.', 1],
    ['FIFA 23', 'Sports', 'PS5', 2022, 6, 'Fun, but the same every year.', 0]
  ];
  const addStarterGames = db.transaction(() => starterGames.forEach(game => insert.run(...game)));
  addStarterGames();
}

// Convert query values to strings safely.
function text(value) {
  return typeof value === 'string' ? value.trim() : '';
}

// READ: return games that match the search, filters and sort order.
app.get('/api/games', (req, res) => {
  const search = text(req.query.q).slice(0, 100);
  const genre = text(req.query.genre);
  const platform = text(req.query.platform);
  const sort = text(req.query.sort);
  const favourite = text(req.query.favourite);
  const minRatingText = text(req.query.minRating);
  const minRating = minRatingText === '' ? 0 : Number(minRatingText);

  if (genre && !GENRES.includes(genre)) return res.status(400).json({ error: 'Invalid genre filter.' });
  if (platform && !PLATFORMS.includes(platform)) return res.status(400).json({ error: 'Invalid platform filter.' });
  if (favourite && favourite !== '1') return res.status(400).json({ error: 'Invalid favourite filter.' });
  if (minRatingText && (!Number.isInteger(minRating) || minRating < 1 || minRating > 10)) {
    return res.status(400).json({ error: 'Minimum rating must be from 1 to 10.' });
  }

  let sql = 'SELECT * FROM games WHERE (title LIKE ? OR notes LIKE ?)';
  const values = [`%${search}%`, `%${search}%`];
  if (genre) { sql += ' AND genre = ?'; values.push(genre); }
  if (platform) { sql += ' AND platform = ?'; values.push(platform); }
  if (minRating) { sql += ' AND rating >= ?'; values.push(minRating); }
  if (favourite === '1') sql += ' AND favourite = 1';

  // Only use a sort expression from this fixed list, never raw user input.
  sql += ` ORDER BY ${Object.prototype.hasOwnProperty.call(SORTS, sort) ? SORTS[sort] : SORTS.title}`;
  res.json(db.prepare(sql).all(...values));
});

// Check all new game information on the server.
function validateGame(game) {
  const title = typeof game.title === 'string' ? game.title.trim() : '';
  const notes = typeof game.notes === 'string' ? game.notes.trim() : '';
  const year = Number(game.year);
  const rating = Number(game.rating);

  if (!title || title.length > 80) return 'Title is required and must be 80 characters or fewer.';
  if (!GENRES.includes(game.genre)) return 'Please choose a valid genre.';
  if (!PLATFORMS.includes(game.platform)) return 'Please choose a valid platform.';
  if (!Number.isInteger(year) || year < 1970 || year > new Date().getFullYear() + 1) return 'Enter a release year from 1970 to next year.';
  if (!Number.isInteger(rating) || rating < 1 || rating > 10) return 'Rating must be a whole number from 1 to 10.';
  const cover = typeof game.cover === 'string' ? game.cover.trim() : '';
  if (notes.length > 300) return 'Notes must be 300 characters or fewer.';
  if (cover.length > 200) return 'Cover filename must be 200 characters or fewer.';
  return null;
}

// CREATE: validate and save a new game.
app.post('/api/games', (req, res) => {
  const game = req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {};
  const error = validateGame(game);
  if (error) return res.status(400).json({ error });

  const result = db.prepare(`INSERT INTO games (title, genre, platform, year, rating, notes, cover)
    VALUES (?, ?, ?, ?, ?, ?, ?)`).run(
    game.title.trim(), game.genre, game.platform, Number(game.year), Number(game.rating),
    typeof game.notes === 'string' ? game.notes.trim() : '',
    typeof game.cover === 'string' ? game.cover.trim() : ''
  );
  res.status(201).json(db.prepare('SELECT * FROM games WHERE id = ?').get(result.lastInsertRowid));
});

// UPDATE: edit an existing game.
app.put('/api/games/:id', (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1) return res.status(404).json({ error: 'Game not found.' });
  const game = req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {};
  const error = validateGame(game);
  if (error) return res.status(400).json({ error });
  const result = db.prepare(`UPDATE games SET title = ?, genre = ?, platform = ?, year = ?, rating = ?, notes = ?, cover = ? WHERE id = ?`).run(
    game.title.trim(), game.genre, game.platform, Number(game.year), Number(game.rating),
    typeof game.notes === 'string' ? game.notes.trim() : '',
    typeof game.cover === 'string' ? game.cover.trim() : '', id
  );
  if (!result.changes) return res.status(404).json({ error: 'Game not found.' });
  res.json(db.prepare('SELECT * FROM games WHERE id = ?').get(id));
});

// UPDATE: switch favourite between 0 and 1.
app.put('/api/games/:id/favourite', (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1) return res.status(404).json({ error: 'Game not found.' });
  const result = db.prepare('UPDATE games SET favourite = 1 - favourite WHERE id = ?').run(id);
  if (!result.changes) return res.status(404).json({ error: 'Game not found.' });
  res.json(db.prepare('SELECT * FROM games WHERE id = ?').get(id));
});

// DELETE: remove a game from the database.
app.delete('/api/games/:id', (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1) return res.status(404).json({ error: 'Game not found.' });
  const result = db.prepare('DELETE FROM games WHERE id = ?').run(id);
  if (!result.changes) return res.status(404).json({ error: 'Game not found.' });
  res.status(204).end();
});

// Return a helpful error for invalid JSON instead of an HTML error page.
app.use((error, req, res, next) => {
  if (error instanceof SyntaxError && error.status === 400 && 'body' in error) {
    return res.status(400).json({ error: 'Please send valid JSON.' });
  }
  res.status(500).json({ error: 'Something went wrong on the server.' });
});

const PORT = Number(process.env.PORT) || 3000;
let server;
if (require.main === module) {
  server = app.listen(PORT, () => console.log(`GameShelf is running at http://localhost:${PORT}`));
}
module.exports = { app, db, server };
