const GENRES = ['Action', 'Platformer', 'RPG', 'Sandbox', 'Racing', 'Sports', 'Puzzle', 'Shooter', 'Strategy', 'Horror'];
const PLATFORMS = ['PC', 'PS5', 'Xbox', 'Switch', 'Mobile'];
let games = [];

const $ = id => document.getElementById(id);

function fillSelect(id, values) {
  $(id).innerHTML += values.map(value => `<option value="${value}">${value}</option>`).join('');
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>'"]/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'}[char]));
}

function coverTitle(title) {
  const words = String(title).trim().split(/\s+/);
  return words.length > 1 ? words.slice(0, 2).join(' ') : title;
}

function coverMarkup(game, className = 'cover') {
  if (game.cover) {
    return `<div class="${className} has-image"><img src="${escapeHtml(game.cover)}" alt="${escapeHtml(game.title)} cover" onerror="this.style.display='none'; this.parentElement.classList.remove('has-image')"><span class="cover-title">${escapeHtml(coverTitle(game.title))}</span></div>`;
  }
  return `<div class="${className}"><span class="cover-title">${escapeHtml(coverTitle(game.title))}</span></div>`;
}

function card(game) {
  return `<article class="game-card" data-id="${game.id}">
    ${coverMarkup(game)}
    <div class="card-body">
      <div class="card-title-row"><h3 class="card-title">${escapeHtml(game.title)}</h3><span class="rating">★ ${Number(game.rating) / 2}/5</span></div>
      <div class="meta">${escapeHtml(game.genre)} · ${escapeHtml(game.platform)} · ${game.year}</div>
      <div class="card-actions"><button class="small-button heart" data-favourite="${game.id}" aria-label="Favourite">${game.favourite ? '♥' : '♡'}</button><span class="meta">View details →</span></div>
    </div>
  </article>`;
}

function listCard(game) {
  return `<article class="list-card">
    ${game.cover ? `<div class="list-cover has-image"><img src="${escapeHtml(game.cover)}" alt="${escapeHtml(game.title)} cover" onerror="this.style.display='none'; this.parentElement.classList.remove('has-image')"></div>` : `<div class="list-cover">${escapeHtml(coverTitle(game.title))}</div>`}
    <div><h3>${escapeHtml(game.title)}</h3><p>★ ${Number(game.rating) / 2}/5 · ${escapeHtml(game.genre)} · ${escapeHtml(game.platform)}</p><p>${escapeHtml(game.notes || 'No notes added.')}</p></div>
    <div class="list-actions"><button class="small-button heart" data-favourite="${game.id}">${game.favourite ? '♥' : '♡'}</button><button class="small-button" data-details="${game.id}">Details</button></div>
  </article>`;
}

async function loadGames() {
  const response = await fetch('/api/games');
  if (!response.ok) throw new Error('Could not load games.');
  games = await response.json();
  renderAll();
}

async function getGames(query = '') {
  const response = await fetch('/api/games' + query);
  if (!response.ok) throw new Error('Could not load games.');
  return response.json();
}

function renderHome() {
  $('homeGames').innerHTML = games.slice(0, 4).map(card).join('') || empty('No games yet.');
  $('homeCount').textContent = `${games.length} game${games.length === 1 ? '' : 's'} in your collection`;
}

function renderGames() {
  const params = new URLSearchParams();
  const q = $('searchInput').value.trim();
  const genre = $('genreFilter').value;
  const platform = $('platformFilter').value;
  const minRating = $('ratingFilter').value;
  const sort = $('sortFilter').value;
  if (q) params.set('q', q);
  if (genre) params.set('genre', genre);
  if (platform) params.set('platform', platform);
  if (minRating) params.set('minRating', minRating);
  if (sort) params.set('sort', sort);

  getGames('?' + params.toString()).then(results => {
    $('gamesGrid').innerHTML = results.map(card).join('') || empty('No games match those filters.');
    $('resultsCount').textContent = `${results.length} result${results.length === 1 ? '' : 's'}`;
  }).catch(showError);
}

function renderSearch() {
  const q = $('searchPageInput').value.trim();
  if (!q) {
    $('searchResults').innerHTML = empty('Start typing to search your games.');
    return;
  }
  getGames('?q=' + encodeURIComponent(q)).then(results => {
    $('searchResults').innerHTML = results.map(listCard).join('') || empty('No games found.');
  }).catch(showError);
}

function renderAll() {
  renderHome();
  if (!$('gamesPage').classList.contains('hidden')) renderGames();
  if (!$('favouritesPage').classList.contains('hidden')) renderFavourites();
}

function getHashParams() {
  const hash = location.hash.replace(/^#/, '');
  const queryIndex = hash.indexOf('?');
  return new URLSearchParams(queryIndex >= 0 ? hash.slice(queryIndex + 1) : '');
}

function renderFavourites() {
  const favourites = games.filter(game => game.favourite);
  $('favouritesList').innerHTML = favourites.map(listCard).join('') || empty('You have no favourites yet. Click the heart on a game to add one.');
}

function empty(message) { return `<div class="empty">${escapeHtml(message)}</div>`; }
function showError(error) { toast(error.message || 'Something went wrong.'); }

function showPage() {
  const rawHash = location.hash.replace('#', '') || 'home';
  const hash = rawHash.split('?')[0];
  document.querySelectorAll('.page').forEach(page => page.classList.add('hidden'));
  const map = {home:'homePage', games:'gamesPage', search:'searchPage', favourites:'favouritesPage', add:'addPage', edit:'addPage', details:'detailsPage'};
  $(map[hash] || 'homePage').classList.remove('hidden');

  if (hash === 'games') renderGames();
  if (hash === 'search') renderSearch();
  if (hash === 'favourites') renderFavourites();
  if (hash === 'add') prepareAdd();
  if (hash === 'edit') prepareEdit();
  if (hash === 'details') renderDetails(Number(getHashParams().get('id')));
  closeMenu();
}

function prepareAdd() {
  $('formHeading').textContent = 'Add a Game';
  $('gameForm').reset();
  $('gameId').value = '';
  $('formMessage').textContent = '';
}

function prepareEdit() {
  const id = Number(getHashParams().get('id'));
  const game = games.find(item => item.id === id);
  if (!game) return location.hash = 'games';
  $('formHeading').textContent = 'Edit Game';
  $('gameId').value = game.id;
  $('title').value = game.title;
  $('genre').value = game.genre;
  $('platform').value = game.platform;
  $('year').value = game.year;
  $('rating').value = game.rating;
  $('notes').value = game.notes;
  $('cover').value = game.cover || '';
  $('formMessage').textContent = '';
}

function renderDetails(id) {
  const game = games.find(item => item.id === id);
  if (!game) return location.hash = 'games';
  const bannerStyle = game.cover ? ` style="background-image: linear-gradient(rgba(18,31,52,.25), rgba(18,31,52,.8)), url('${escapeHtml(game.cover)}'); background-size: cover; background-position: center;"` : '';
  $('detailsContent').innerHTML = `<div class="details-banner"${bannerStyle}><div><p class="eyebrow" style="color:#dce9f7">GAME DETAILS</p><h2>${escapeHtml(game.title)}</h2></div></div>
    <div class="details-body">
      <div class="details-grid">
        <div class="detail-item"><span>Genre</span><strong>${escapeHtml(game.genre)}</strong></div>
        <div class="detail-item"><span>Platform</span><strong>${escapeHtml(game.platform)}</strong></div>
        <div class="detail-item"><span>Release year</span><strong>${game.year}</strong></div>
        <div class="detail-item"><span>Rating</span><strong>★ ${Number(game.rating) / 2}/5</strong></div>
      </div>
      <p class="details-description">${escapeHtml(game.notes || 'No description has been added yet.')}</p>
      <div class="details-actions">
        <button class="primary-button" data-favourite="${game.id}">${game.favourite ? '♥ Remove favourite' : '♡ Add favourite'}</button>
        <a class="secondary-button" href="#edit?${new URLSearchParams({id: game.id})}">Edit</a>
        <button class="danger-button" data-delete="${game.id}">Delete</button>
      </div>
    </div>`;
}

async function toggleFavourite(id) {
  const response = await fetch(`/api/games/${id}/favourite`, {method:'PUT'});
  if (!response.ok) throw new Error('Could not update favourite.');
  const updated = await response.json();
  games = games.map(game => game.id === updated.id ? updated : game);
  renderAll();
  showPage();
  toast(updated.favourite ? 'Added to favourites.' : 'Removed from favourites.');
}

async function deleteGame(id) {
  if (!confirm('Delete this game?')) return;
  const response = await fetch(`/api/games/${id}`, {method:'DELETE'});
  if (!response.ok) throw new Error('Could not delete game.');
  games = games.filter(game => game.id !== id);
  location.hash = 'games';
  renderAll();
  toast('Game deleted.');
}

$('gameForm').addEventListener('submit', async event => {
  event.preventDefault();
  $('formMessage').textContent = '';
  const id = $('gameId').value;
  const game = {title:$('title').value, genre:$('genre').value, platform:$('platform').value, year:$('year').value, rating:$('rating').value, notes:$('notes').value, cover:$('cover').value.trim()};
  try {
    const response = await fetch(id ? `/api/games/${id}` : '/api/games', {method:id ? 'PUT' : 'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(game)});
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'Could not save game.');
    if (id) games = games.map(item => item.id === data.id ? data : item); else games.push(data);
    toast(id ? 'Game updated.' : 'Game added.');
    location.hash = 'games';
  } catch (error) { $('formMessage').textContent = error.message; }
});

document.addEventListener('click', event => {
  const cardEl = event.target.closest('.game-card');
  if (event.target.closest('[data-favourite]')) {
    event.stopPropagation(); toggleFavourite(Number(event.target.closest('[data-favourite]').dataset.favourite)).catch(showError); return;
  }
  if (event.target.closest('[data-details]')) { location.hash = `details?${new URLSearchParams({id:event.target.closest('[data-details]').dataset.details})}`; return; }
  if (event.target.closest('[data-delete]')) { deleteGame(Number(event.target.closest('[data-delete]').dataset.delete)).catch(showError); return; }
  if (cardEl) location.hash = `details?${new URLSearchParams({id:cardEl.dataset.id})}`;
});

$('searchInput').addEventListener('input', renderGames);
['genreFilter','platformFilter','ratingFilter','sortFilter'].forEach(id => $(id).addEventListener('change', renderGames));
$('searchPageInput').addEventListener('input', renderSearch);
$('clearFilters').addEventListener('click', () => { $('searchInput').value=''; $('genreFilter').value=''; $('platformFilter').value=''; $('ratingFilter').value=''; $('sortFilter').value='title'; renderGames(); });
$('searchButton').addEventListener('click', () => location.hash = 'search');
$('menuButton').addEventListener('click', openMenu);
$('closeMenu').addEventListener('click', closeMenu);
$('menuOverlay').addEventListener('click', closeMenu);
$('detailsBack').addEventListener('click', () => location.hash = 'games');
window.addEventListener('hashchange', showPage);

function openMenu() { $('sideMenu').classList.add('open'); $('menuOverlay').classList.add('open'); $('sideMenu').setAttribute('aria-hidden','false'); }
function closeMenu() { $('sideMenu').classList.remove('open'); $('menuOverlay').classList.remove('open'); $('sideMenu').setAttribute('aria-hidden','true'); }
let toastTimer;
function toast(message) { clearTimeout(toastTimer); $('toast').textContent = message; $('toast').classList.add('show'); toastTimer = setTimeout(() => $('toast').classList.remove('show'), 2200); }

fillSelect('genreFilter', GENRES);
fillSelect('platformFilter', PLATFORMS);
fillSelect('genre', GENRES);
fillSelect('platform', PLATFORMS);
loadGames().then(showPage).catch(showError);

if ('serviceWorker' in navigator) window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));
