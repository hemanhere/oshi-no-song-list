let coversData = [];
let coversLoadState = 'idle';
let currentlyOpenOrder = null;

function getYouTubeId(url) {
  if (!url) return '';
  const match = url.match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?.*v=|embed\/|v\/))([a-zA-Z0-9_-]{11})/);
  return match ? match[1] : '';
}

function getYouTubeThumbnail(url) {
  const id = getYouTubeId(url);
  return id ? `https://img.youtube.com/vi/${id}/hqdefault.jpg` : '';
}

async function fetchCovers() {
  coversLoadState = 'loading';
  showListStatus('coverList', '正在載入翻唱作品，請稍候…');
  try {
    const res = await fetch('covers.json');
    if (!res.ok) {
      throw new Error(`翻唱資料請求失敗：HTTP ${res.status}`);
    }
    coversData = await res.json();
    coversLoadState = 'ready';
    handleSortAndRender();
  } catch (err) {
    coversLoadState = 'error';
    console.error('載入 covers.json 失敗：', err);
    showLoadError(
      'coverList',
      '翻唱資料載入失敗，請稍後重試。',
      fetchCovers
    );
  }
}

function renderCoverCredits(container, credits) {
  container.replaceChildren();

  if (!Array.isArray(credits) || credits.length === 0) return;

  const heading = document.createElement('strong');
  heading.textContent = '演出與製作：';

  const list = document.createElement('ul');
  list.className = 'credits-list';

  credits.forEach(credit => {
    if (!credit || typeof credit !== 'object') return;

    const name =
      typeof credit.name === 'string' ? credit.name.trim() : '';
    const role =
      typeof credit.role === 'string' ? credit.role.trim() : '';

    if (!name) return;

    const item = document.createElement('li');

    const roleLabel = document.createElement('span');
    roleLabel.className = 'credit-role';
    roleLabel.textContent = role;

    const person = document.createElement('span');
    person.className = 'credit-person';

    const nameLabel = document.createElement('span');
    nameLabel.className = 'credit-name';
    nameLabel.textContent = name;

    person.append(nameLabel);
    item.append(roleLabel, person);

    const rawUrl = typeof credit.url === 'string' ? credit.url.trim() : '';

    if (rawUrl) {
      try {
        const url = new URL(rawUrl);

        if (url.protocol === 'https:' || url.protocol === 'http:') {
          const link = document.createElement('a');
          link.href = url.href;
          link.target = '_blank';
          link.rel = 'noopener noreferrer';
          link.className = 'credit-link';

          const isX = [
            'x.com',
            'www.x.com',
            'twitter.com',
            'www.twitter.com'
          ].includes(url.hostname);

          link.textContent = isX ? '𝕏' : '連結';
          link.setAttribute(
            'aria-label',
            `${name}的${isX ? 'X 頁面' : '相關連結'}（另開分頁）`
          );

          person.append(link);
        }
      } catch {
        // Keep the credit text when the URL is invalid.
      }
    }

    list.append(item);
  });

  if (list.childElementCount > 0) {
    container.append(heading, list);
  }
}

function appendSourceChannel(row, channel) {
  const name = typeof channel?.name === 'string' ? channel.name.trim() : '';
  if (!name) return;
  const source = document.createElement('span');
  source.className = 'cover-source';
  source.append('來源頻道：', name);
  row.append(source);
  let url;
  try { url = new URL(channel.url); } catch { return; }
  if (url.protocol !== 'https:' || !['youtube.com', 'www.youtube.com', 'm.youtube.com'].includes(url.hostname)) return;
  const link = document.createElement('a');
  link.className = 'source-channel-link';
  link.href = url.href;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  link.setAttribute('aria-label', '前往 ' + name + ' 的 YouTube 頻道（另開分頁）');
  link.innerHTML = '<svg aria-hidden="true" focusable="false" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 3h7v7m0-7L10 14"/><path d="M10 5H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-5"/></svg>';
  // Keep the last character and link icon together.
  const chars = Array.from(name);
  const tail = document.createElement('span');
  tail.className = 'cover-source-tail';
  tail.append(chars.pop(), link);
  source.replaceChildren('來源頻道：' + chars.join(''), tail);
}

function renderCovers(covers) {
  const container = document.getElementById('coverList');
  const isEmbedEnabled = document.getElementById('embedToggle')?.checked || false;

  if (covers.length === 0) {
    showListStatus(
      'coverList',
      coversData.length === 0
        ? '目前尚無翻唱作品資料。'
        : '找不到符合條件的翻唱作品。'
    );
    return;
  }

  container.innerHTML = covers.map(cover => {
    const coverUrl = getOptionalUrl(cover.coverUrl);
    const originalUrl = getOptionalUrl(cover.originalUrl);
    const karaokeUrl = getOptionalUrl(cover.karaokeUrl);
    const videoId = getYouTubeId(coverUrl);
    const isOpen = (currentlyOpenOrder === cover.order.toString());
    const embedUrl = videoId ? `https://www.youtube.com/embed/${videoId}` : '';

    // Create the player only when the card opens.
    const embedHtml = (isEmbedEnabled && videoId) ? `
      <div class="details-preview" data-embed-url="${embedUrl}"></div>
    ` : '';
    return `
    <details class="song-card" data-order="${escapeHtml(cover.order)}" ${isOpen ? 'open' : ''}>
      <summary class="cover-summary">
        <span class="cover-order">#${escapeHtml(cover.order)}</span>
        ${getYouTubeThumbnail(coverUrl) ? `
          <img src="${getYouTubeThumbnail(coverUrl)}" alt="縮圖" class="cover-thumb-first-layer" loading="lazy">
        ` : ''}
        ${coverUrl
          ? `<a href="${escapeHtml(coverUrl)}" target="_blank" class="cover-title-link" onclick="event.stopPropagation();">
              ${escapeHtml(cover.title)}
            </a>`
          : `<span class="cover-title-link">
              ${escapeHtml(cover.title)} <small>（影片連結待補）</small>
            </span>`}
        <span class="cover-date">發布日期：${escapeHtml(cover.releaseDate)}</span>
        <div class="details-hint">
          詳細資訊 <span class="triangle-icon">▼</span>
        </div>
      </summary>

      <div class="card-details">
        <div class="details-info">
          <p><strong>本家樣：</strong> 
            ${originalUrl
              ? `<a href="${escapeHtml(originalUrl)}" target="_blank" class="btn-link">${escapeHtml(cover.originalTitle || '點我看本家樣')} </a>`
              : `<span>${escapeHtml(cover.originalTitle || '')}</span> <span style="color: #888;">(連結待補)</span>`}
          </p>
          <p><strong>カラオケ (伴奏)：</strong> 
            ${karaokeUrl
              ? `<a href="${escapeHtml(karaokeUrl)}" target="_blank" class="btn-link">${escapeHtml(cover.karaokeTitle || '點我看 YT 伴奏')} </a>`
              : '<span style="color: #888;">(待補)</span>'}
          </p>
          <div class="cover-credits"></div>
          <p><strong>備註：</strong> <span class="song-note"></span></p>
        </div>
        ${embedHtml}
      </div>
    </details>
  `}).join('');
  container.querySelectorAll('.song-card').forEach((card, index) => {
    const cover = covers[index];
    card.querySelector('.song-note').textContent = cover.note || '無';
    renderCoverCredits(card.querySelector('.cover-credits'), cover.credits);
    appendSourceChannel(card.querySelector('.cover-date'), cover.sourceChannel);
  });
  bindDetailsEvents();
}

function updateCoverMedia(details) {
  const preview = details.querySelector('.details-preview');
  if (!preview) return;

  if (!details.open) {
    preview.replaceChildren();
    return;
  }

  const embedUrl = preview.dataset.embedUrl;
  if (!embedUrl || preview.querySelector('iframe')) return;

  const wrapper = document.createElement('div');
  wrapper.className = 'embed-container';

  const iframe = document.createElement('iframe');
  iframe.src = embedUrl;
  iframe.title =
    details.querySelector('.cover-title-link')?.textContent.trim() || '翻唱影片';
  iframe.allowFullscreen = true;
  iframe.allow =
    'accelerometer; clipboard-write; encrypted-media; gyroscope; picture-in-picture';

  wrapper.append(iframe);
  preview.replaceChildren(wrapper);
}

function bindDetailsEvents() {
  const detailsList = document.querySelectorAll('.song-card');

  detailsList.forEach(details => {
    // Restore the player for the open card after rendering.
    updateCoverMedia(details);

    details.addEventListener('toggle', function() {
      if (this.open) {
        currentlyOpenOrder = this.dataset.order;

        detailsList.forEach(other => {
          if (other !== this && other.open) {
            other.open = false;
            updateCoverMedia(other);
          }
        });
      } else if (currentlyOpenOrder === this.dataset.order) {
        currentlyOpenOrder = null;
      }

      updateCoverMedia(this);
    });
  });
}

function handleSortAndRender() {
  if (coversLoadState !== 'ready') return;
  const keyword = document.getElementById('searchInput').value.trim().toLowerCase();
  const sortValue = document.getElementById('sortSelect').value;

  let filtered = coversData.filter(cover => 
    cover.title.toLowerCase().includes(keyword) || 
    (cover.originalTitle && cover.originalTitle.toLowerCase().includes(keyword))
  );

  filtered.sort((a, b) => {
    return sortValue === 'order-asc' ? a.order - b.order : b.order - a.order;
  });

  renderCovers(filtered);
}

document.addEventListener('DOMContentLoaded', () => {

  const searchInput = document.getElementById('searchInput');
  const clearBtn = document.getElementById('clearSearchBtn');
  const sortSelect = document.getElementById('sortSelect');

  searchInput.addEventListener('input', () => {
    clearBtn.classList.toggle('hidden', searchInput.value === '');
    handleSortAndRender();
  });

  clearBtn.addEventListener('click', () => {
    searchInput.value = '';
    clearBtn.classList.add('hidden');
    handleSortAndRender();
  });

  sortSelect.addEventListener('change', handleSortAndRender);

  // Keep the current card open when switching player modes.
  const embedToggle = document.getElementById('embedToggle');
  if (embedToggle) {
    embedToggle.addEventListener('change', handleSortAndRender);
  }

  fetchCovers();
});
