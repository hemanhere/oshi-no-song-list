let songsData = [];
let songsLoadState = 'idle';

// Parse the YouTube video ID and optional start time.
function parseYouTubeUrl(url) {
  if (!url) return { id: '', start: 0 };
  const idMatch = url.match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?.*v=|embed\/|v\/|live\/))([a-zA-Z0-9_-]{11})/);
  const id = idMatch ? idMatch[1] : '';
  
  let start = 0;
  const timeMatch = url.match(/[?&]t=([^&]+)/);
  if (timeMatch) {
    const timeStr = timeMatch[1];
    if (/^\d+$/.test(timeStr)) {
      start = parseInt(timeStr, 10);
    } else {
      const m = timeStr.match(/(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?/);
      if (m) {
        start = (parseInt(m[1]||0,10)*3600) + (parseInt(m[2]||0,10)*60) + parseInt(m[3]||0,10);
      }
    }
  }
  return { id, start };
}

function getYouTubeThumbnail(url, quality = 'maxresdefault') {
  const { id } = parseYouTubeUrl(url);
  return id ? `https://img.youtube.com/vi/${id}/${quality}.jpg` : '';
}

function createStreamThumbnail(streamUrl, title) {
  const link = document.createElement('a');
  link.href = streamUrl;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  link.title = '點擊前往直播';
  link.className = 'embed-container stream-preview';
  link.setAttribute('aria-label', `${title || '直播'}：點擊前往直播`);

  const image = document.createElement('img');
  image.className = 'stream-thumb';
  image.alt = `${title || '直播'}的影片縮圖`;
  image.loading = 'lazy';
  let usingFallback = false;

  function showUnavailable() {
    const message = document.createElement('span');
    message.className = 'stream-thumbnail-fallback';
    message.textContent = '縮圖無法載入，點此前往直播';
    link.replaceChildren(message);
  }

  function loadFallback() {
    if (!link.isConnected) return;
    if (usingFallback) {
      showUnavailable();
      return;
    }
    usingFallback = true;
    image.src = getYouTubeThumbnail(streamUrl, 'hqdefault');
  }

  image.addEventListener('error', loadFallback);
  image.addEventListener('load', () => {
    // YouTube can return a 120×90 placeholder with HTTP 200.
    if (image.naturalWidth <= 120 && image.naturalHeight <= 90) {
      loadFallback();
    }
  });
  image.src = getYouTubeThumbnail(streamUrl);
  link.append(image);
  return link;
}

async function fetchSongs() {
  songsLoadState = 'loading';
  showListStatus('songList', '正在載入歌單，請稍候…');  
  try {
    const response = await fetch('songList.json?v=20261204-render');
    if (!response.ok) {
      throw new Error(`歌單資料請求失敗：HTTP ${response.status}`);
    }
    songsData = await response.json();
    songsLoadState = 'ready';
    handleSortAndRender();
  } catch (error) {
    songsLoadState = 'error';
    console.error('資料載入失敗:', error);
    showLoadError(
      'songList',
      '歌單資料載入失敗，請稍後重試。',
      fetchSongs
    );
  }
}

function renderSongs(songs) {
  const container = document.getElementById('songList');
  container.innerHTML = '';

  if (songs.length === 0) {
    showListStatus(
      'songList',
      songsData.length === 0
        ? '目前尚無歌單資料。'
        : '找不到符合條件的歌曲。'
    );
    return;
  }

  songs.forEach(song => {
    const karaokeUrl = getOptionalUrl(song.karaokeUrl);
    const card = document.createElement('div');
    card.className = 'song-card';

    card.dataset.streamUrl = getOptionalUrl(song.latestStreamUrl);
    card.dataset.title = song.title || '';
    
    card.innerHTML = `
      <details>
        <summary>
          <div class="summary-header">
            <div class="row-1">
              <span class="order-badge"># ${escapeHtml(song.order)}</span>
              <span class="song-title">${escapeHtml(song.title)}</span>
            </div>
            <div class="row-2">
              <span> 最新直播: ${escapeHtml(song.latestStreamDate)}</span>
              <span> 唱過 ${escapeHtml(song.singCount)} 次</span>
            </div>
          </div>
          <span class="expand-icon">▼</span>
        </summary>

        <div class="card-details">
          <div class="details-info">
            <p><strong>原唱：</strong> ${escapeHtml(song.artist)}</p>
            <p class="vod-link-p"></p>
            <p><strong>カラオケ (伴奏)：</strong> 
              ${karaokeUrl
                ? `<a href="${escapeHtml(karaokeUrl)}" target="_blank" class="btn-link">${escapeHtml(song.karaokeTitle || '點我看 YT 伴奏')} </a>`
                : '<span style="color: #888;">(待補)</span>'}
            </p>
            <p><strong>備註：</strong> <span class="song-note"></span></p>
          </div>
          <div class="details-preview"></div>
        </div>
      </details>
    `;
    card.querySelector('.song-note').textContent = song.note || '無';

    const detailsEl = card.querySelector('details');
    detailsEl.addEventListener('toggle', () => {
      if (detailsEl.open) {
        // Keep only one card open at a time.
        document.querySelectorAll('.song-card details[open]').forEach(other => {
          if (other !== detailsEl) other.open = false;
        });
        updateCardMedia(card);
      } else {
        // Remove the media to stop playback.
        const preview = card.querySelector('.details-preview');
        if (preview) preview.innerHTML = '';
      }
    });
    container.appendChild(card);
    updateCardMedia(card);
  });
}

function updateCardMedia(card) {
  const isEmbed = document.getElementById('embedPlayerToggle')?.checked || false;
  const streamUrl = card.dataset.streamUrl;
  const title = card.dataset.title;
  const vodP = card.querySelector('.vod-link-p');
  const preview = card.querySelector('.details-preview');
  const detailsEl = card.querySelector('details');

  if (vodP) {
    // Keep the missing-link message visible in player mode.
    vodP.style.display = isEmbed && streamUrl ? 'none' : 'block';

    const label = document.createElement('strong');
    label.textContent = '最新直播 VOD：';
    vodP.replaceChildren(label, ' ');

    if (streamUrl) {
      const link = document.createElement('a');
      link.href = streamUrl;
      link.target = '_blank';
      link.className = 'btn-link';
      link.textContent = '前往';
      vodP.append(link);
    } else {
      const placeholder = document.createElement('span');
      placeholder.style.color = '#888';
      placeholder.textContent = '(待補)';
      vodP.append(placeholder);
    }  
  }

  if (!preview) return;

  // Load media only while the card is open.
  if (detailsEl && detailsEl.open) {
    const { id, start } = parseYouTubeUrl(streamUrl);
    if (id) {
      if (isEmbed) {
        preview.innerHTML = `
          <div class="embed-container">
            <iframe src="https://www.youtube.com/embed/${id}${start ? `?start=${start}` : ''}" title="${escapeHtml(title)}" allow="accelerometer; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowfullscreen></iframe>
          </div>
        `;
      } else {
        preview.replaceChildren(createStreamThumbnail(streamUrl, title));
      }
    } else {
      preview.innerHTML = '';
    }
  } else {
    preview.innerHTML = '';
  }
}

function handleSortAndRender() {
  if (songsLoadState !== 'ready') return;
  const keyword = document.getElementById('searchInput').value.toLowerCase().trim();
  const [field, direction] = document.getElementById('sortSelect').value.split('-');

  let filtered = songsData.filter(song => {
    // A leading # searches notes only.
    if (keyword.startsWith('#')) {
      return (song.note || '').toLowerCase().includes(keyword);
    }

    return String(song.title).toLowerCase().includes(keyword) || 
           String(song.artist).toLowerCase().includes(keyword);
  });

  filtered.sort((a, b) => {
    let valA = a[field];
    let valB = b[field];

    if (field === 'latestStreamDate') {
      valA = new Date(valA);
      valB = new Date(valB);
    }

    if (direction === 'asc') {
      if (valA > valB) return 1;
      if (valA < valB) return -1;
    } else {
      if (valA < valB) return 1;
      if (valA > valB) return -1;
    }
    // Break ties by descending song order.
    return b.order - a.order;
  });

  renderSongs(filtered);
}

const searchInput = document.getElementById('searchInput');
const clearSearchBtn = document.getElementById('clearSearchBtn');
const embedPlayerToggle = document.getElementById('embedPlayerToggle');

document.getElementById('sortSelect').addEventListener('change', handleSortAndRender);

if (embedPlayerToggle) {
  embedPlayerToggle.checked = false;

  embedPlayerToggle.addEventListener('change', (e) => {
    // Keep the current card open when switching player modes.
    document.querySelectorAll('.song-card').forEach(updateCardMedia);    
  });
}

searchInput.addEventListener('input', () => {
  clearSearchBtn.classList.toggle('hidden', searchInput.value === '');
  handleSortAndRender();
});

clearSearchBtn.addEventListener('click', () => {
  searchInput.value = '';
  clearSearchBtn.classList.add('hidden');
  searchInput.focus();
  handleSortAndRender();
});

fetchSongs();
