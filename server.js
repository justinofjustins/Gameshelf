const express = require('express');
const path = require('path');
const Database = require('better-sqlite3');

const app = express();
const db = new Database(path.join(__dirname, 'games.db'));

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

//make the games table if it does not exist
db.prepare(`
  CREATE TABLE IF NOT EXISTS games (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    genre TEXT NOT NULL,
    platform TEXT NOT NULL,
    year INTEGER NOT NULL,
    rating INTEGER NOT NULL,
    notes TEXT NOT NULL DEFAULT '',
    favourite INTEGER NOT NULL DEFAULT 0
  )
`).run();

const genres = ['Action', 'Platformer', 'RPG', 'Sandbox', 'Racing', 'Sports', 'Puzzle', 'Shooter', 'Strategy', 'Horror'];
const platforms = ['PC', 'PS5', 'Xbox', 'Switch', 'Mobile'];

//add a few games the first time the app is run
if (db.prepare('SELECT COUNT(*) AS count FROM games').get().count === 0) {
  const add = db.prepare(`
    INSERT INTO games (title, genre, platform, year, rating, notes, favourite)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  add.run('Hollow Knight', 'Platformer', 'PC', 2017, 10, 'Amazing atmosphere.', 1);
  add.run('Minecraft', 'Sandbox', 'PC', 2011, 9, 'Fun to play with friends.', 0);
  add.run('Mario Kart 8 Deluxe', 'Racing', 'Switch', 2017, 8, 'Great with friends.', 0);
  add.run('The Witcher 3', 'RPG', 'PC', 2015, 10, 'Great side quests.', 1);
  add.run('FIFA 23', 'Sports', 'PS5', 2022, 6, 'Fun football game.', 0);
}

//GET = read games from the database
app.get('/api/games', (req, res) => {
  const search = String(req.query.search || '').trim();
  const genre = String(req.query.genre || '').trim();
  const platform = String(req.query.platform || '').trim();

  let sql = 'SELECT * FROM games WHERE title LIKE ?';
  const values = [`%${search}%`];

  if (genre) {
    sql += ' AND genre = ?';
    values.push(genre);
  }

  if (platform) {
    sql += ' AND platform = ?';
    values.push(platform);
  }

  sql += ' ORDER BY title';
  res.json(db.prepare(sql).all(...values));
});

//check the information before saving a new game
function validGame(game) {
  if (!game.title || game.title.trim() === '') return 'Title is required.';
  if (!genres.includes(game.genre)) return 'Choose a valid genre.';
  if (!platforms.includes(game.platform)) return 'Choose a valid platform.';
  if (!Number.isInteger(Number(game.year))) return 'Year must be a number.';
  if (Number(game.rating) < 1 || Number(game.rating) > 10) return 'Rating must be 1 to 10.';
  return null;
}

//POST = add a new game
app.post('/api/games', (req, res) => {
  const error = validGame(req.body);
  if (error) return res.status(400).json({ error });

  const game = req.body;
  const result = db.prepare(`
    INSERT INTO games (title, genre, platform, year, rating, notes)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(
    game.title.trim(),
    game.genre,
    game.platform,
    Number(game.year),
    Number(game.rating),
    String(game.notes || '').trim()
  );

  const newGame = db.prepare('SELECT * FROM games WHERE id = ?').get(result.lastInsertRowid);
  res.status(201).json(newGame);
});

// PUT = change the favourite value.
app.put('/api/games/:id/favourite', (req, res) => {
  const id = Number(req.params.id);
  const game = db.prepare('SELECT * FROM games WHERE id = ?').get(id);

  if (!game) return res.status(404).json({ error: 'Game not found.' });

  const newValue = game.favourite ? 0 : 1;
  db.prepare('UPDATE games SET favourite = ? WHERE id = ?').run(newValue, id);

  res.json(db.prepare('SELECT * FROM games WHERE id = ?').get(id));
});

//DELETE = remove a game
app.delete('/api/games/:id', (req, res) => {
  const result = db.prepare('DELETE FROM games WHERE id = ?').run(Number(req.params.id));

  if (result.changes === 0) {
    return res.status(404).json({ error: 'Game not found.' });
  }

  res.json({ message: 'Game deleted.' });
});

app.listen(3000, () => {
  console.log('GameShelf is running at http://localhost:3000');
});
