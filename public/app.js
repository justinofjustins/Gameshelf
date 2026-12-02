//get the games from the server and show them on the page
async function loadGames() {
  const search = document.getElementById('search').value;
  const genre = document.getElementById('genre').value;
  const platform = document.getElementById('platform').value;

  const params = new URLSearchParams({ search, genre, platform });
  const response = await fetch('/api/games?' + params);
  const games = await response.json();

  showGames(games);
}

//put the games into HTML cards
function showGames(games) {
  const area = document.getElementById('games');
  area.innerHTML = '';

  if (games.length === 0) {
    area.innerHTML = '<p>No games found.</p>';
    return;
  }

  games.forEach(game => {
    const card = document.createElement('div');
    card.className = 'card';

    card.innerHTML = `
      <h3>${game.title}</h3>
      <p>${game.genre} | ${game.platform}</p>
      <p>Year: ${game.year}</p>
      <p>Rating: ${game.rating}/10</p>
      <p>${game.notes}</p>
      <button onclick="favouriteGame(${game.id})">
        ${game.favourite ? '★ Favourite' : '☆ Favourite'}
      </button>
      <button onclick="deleteGame(${game.id})">Delete</button>
    `;

    area.appendChild(card);
  });
}

//add a new game
document.getElementById('gameForm').addEventListener('submit', async function (event) {
  event.preventDefault();

  const game = {
    title: document.getElementById('title').value,
    genre: document.getElementById('newGenre').value,
    platform: document.getElementById('newPlatform').value,
    year: document.getElementById('year').value,
    rating: document.getElementById('rating').value,
    notes: document.getElementById('notes').value
  };

  const response = await fetch('/api/games', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(game)
  });

  const result = await response.json();

  if (!response.ok) {
    alert(result.error);
    return;
  }

  alert('Game added!');
  this.reset();
  loadGames();
});

//change the favourite value
async function favouriteGame(id) {
  await fetch('/api/games/' + id + '/favourite', { method: 'PUT' });
  loadGames();
}

//delete a game
async function deleteGame(id) {
  if (!confirm('Delete this game?')) return;

  await fetch('/api/games/' + id, { method: 'DELETE' });
  loadGames();
}

document.getElementById('searchButton').addEventListener('click', loadGames);
document.getElementById('genre').addEventListener('change', loadGames);
document.getElementById('platform').addEventListener('change', loadGames);

loadGames();
