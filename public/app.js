// ═══════════════════════════════════════════════════════════════════
// QuickClip — WebRTC Peer-to-Peer Client (No Server Required)
// ═══════════════════════════════════════════════════════════════════
(() => {
  'use strict';

  // ── State ──────────────────────────────────────────────────────
  let peer = null;
  let conn = null;         // DataConnection to the other device
  let isHost = false;
  let roomCode = null;
  let items = [];
  let currentType = 'text';
  let expiryInterval = null;
  let expiryDeadline = null;
  const EXPIRY_MS = 5 * 60 * 1000; // 5 minutes

  // ── DOM ────────────────────────────────────────────────────────
  const $ = s => document.querySelector(s);
  const $$ = s => document.querySelectorAll(s);

  const connectView     = $('#connect-view');
  const roomView        = $('#room-view');
  const cardCreate      = $('#card-create');
  const btnJoin         = $('#btn-join');
  const inputCode       = $('#input-code');
  const joinError       = $('#join-error');
  const roomCodeDisplay = $('#room-code-display');
  const roomCodeChip    = $('#room-code-chip');
  const btnLeave        = $('#btn-leave');
  const statusPill      = $('#status-pill');
  const statusText      = $('#status-text');
  const expiryTime      = $('#expiry-time');
  const itemLabel       = $('#item-label');
  const itemContent     = $('#item-content');
  const itemFileWrapper = $('#item-file-wrapper');
  const itemFile        = $('#item-file');
  const selectedFileName= $('#selected-file-name');
  const btnSend         = $('#btn-send');
  const feedList        = $('#feed-list');
  const emptyState      = $('#empty-state');
  const btnClearAll     = $('#btn-clear-all');
  const toastContainer  = $('#toast-container');
  const modalExpired    = $('#modal-expired');
  const btnGoHome       = $('#btn-go-home');
  const composeTabs     = $$('.compose-tab');

  // ── Generate Short Code ────────────────────────────────────────
  function genCode() {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let code = '';
    for (let i = 0; i < 6; i++) code += chars[Math.floor(Math.random() * chars.length)];
    return code;
  }

  // Prefix for PeerJS IDs to avoid collisions
  const PEER_PREFIX = 'quickclip-share-';

  // ── Create PeerJS Instance ─────────────────────────────────────
  function createPeer(id) {
    return new Promise((resolve, reject) => {
      const p = new Peer(id, {
        debug: 0,
        config: {
          iceServers: [
            { urls: 'stun:stun.l.google.com:19302' },
            { urls: 'stun:stun1.l.google.com:19302' },
          ]
        }
      });
      p.on('open', () => resolve(p));
      p.on('error', (err) => {
        console.error('Peer error:', err);
        reject(err);
      });
    });
  }

  // ── View Management ────────────────────────────────────────────
  function showView(view) {
    connectView.classList.remove('active');
    roomView.classList.remove('active');
    view.classList.add('active');
  }

  function setStatus(connected) {
    if (connected) {
      statusPill.classList.remove('waiting');
      statusText.textContent = 'Connected';
    } else {
      statusPill.classList.add('waiting');
      statusText.textContent = 'Waiting...';
    }
  }

  function enterRoom(code) {
    roomCode = code;
    roomCodeDisplay.textContent = code;
    setStatus(false);
    resetExpiry();
    showView(roomView);
  }

  function leaveRoom() {
    if (conn) { conn.close(); conn = null; }
    if (peer) { peer.destroy(); peer = null; }
    if (expiryInterval) clearInterval(expiryInterval);
    roomCode = null;
    items = [];
    isHost = false;
    // Clear feed
    feedList.querySelectorAll('.item-card').forEach(el => el.remove());
    emptyState.style.display = '';
    showView(connectView);
    joinError.textContent = '';
    inputCode.value = '';
  }

  // ── Expiry Timer ───────────────────────────────────────────────
  function resetExpiry() {
    expiryDeadline = Date.now() + EXPIRY_MS;
    if (expiryInterval) clearInterval(expiryInterval);
    expiryInterval = setInterval(() => {
      const left = Math.max(0, expiryDeadline - Date.now());
      const m = Math.floor(left / 60000);
      const s = Math.floor((left % 60000) / 1000);
      expiryTime.textContent = `${m}:${s.toString().padStart(2, '0')}`;
      if (left <= 0) {
        clearInterval(expiryInterval);
        modalExpired.classList.add('active');
        leaveRoom();
      }
    }, 1000);
  }

  // ── Wire Up DataConnection ─────────────────────────────────────
  function wireConnection(connection) {
    conn = connection;

    conn.on('open', () => {
      setStatus(true);
      toast('Device connected!', 'success');
      resetExpiry();
      // If host, send existing items to the joiner
      if (isHost && items.length > 0) {
        conn.send({ type: 'sync', items });
      }
    });

    conn.on('data', (data) => {
      resetExpiry();
      if (data.type === 'sync') {
        // Full state sync from host
        items = data.items;
        renderAllItems();
      } else if (data.type === 'new-item') {
        items.push(data.item);
        renderItem(data.item);
      } else if (data.type === 'delete-item') {
        items = items.filter(i => i.id !== data.id);
        removeItemEl(data.id);
      } else if (data.type === 'clear-all') {
        items = [];
        clearAllItems();
      }
    });

    conn.on('close', () => {
      setStatus(false);
      toast('Other device disconnected.', 'info');
      conn = null;
    });

    conn.on('error', (err) => {
      console.error('Connection error:', err);
      toast('Connection error.', 'error');
    });
  }

  // ═══════════════ CREATE ROOM ═══════════════
  cardCreate.addEventListener('click', async () => {
    const code = genCode();
    const peerId = PEER_PREFIX + code;

    cardCreate.style.pointerEvents = 'none';
    cardCreate.style.opacity = '0.6';

    try {
      peer = await createPeer(peerId);
      isHost = true;
      enterRoom(code);
      toast('Room created! Share the code with another device.', 'success');

      // Listen for incoming connections
      peer.on('connection', (incoming) => {
        wireConnection(incoming);
      });

    } catch (err) {
      if (err.type === 'unavailable-id') {
        toast('Code collision — please try again.', 'error');
      } else {
        toast('Failed to create room. Check your connection.', 'error');
      }
    } finally {
      cardCreate.style.pointerEvents = '';
      cardCreate.style.opacity = '';
    }
  });

  // ═══════════════ JOIN ROOM ═══════════════
  async function joinRoom() {
    const code = inputCode.value.trim().toUpperCase();
    if (code.length < 4) {
      joinError.textContent = 'Enter a valid room code';
      return;
    }
    joinError.textContent = '';
    btnJoin.disabled = true;
    btnJoin.querySelector('svg + span, span')?.remove;

    try {
      // Create our own peer (random ID)
      peer = await createPeer(undefined); // auto-generate ID
      isHost = false;

      const targetId = PEER_PREFIX + code;
      const connection = peer.connect(targetId, { reliable: true });

      // Timeout if connection doesn't open in 8s
      const timeout = setTimeout(() => {
        connection.close();
        peer.destroy();
        peer = null;
        joinError.textContent = 'Room not found or connection timed out.';
        btnJoin.disabled = false;
      }, 8000);

      connection.on('open', () => {
        clearTimeout(timeout);
        wireConnection(connection);
        enterRoom(code);
        toast('Connected! You can now share items.', 'success');
        btnJoin.disabled = false;
      });

      connection.on('error', (err) => {
        clearTimeout(timeout);
        console.error('Join error:', err);
        joinError.textContent = 'Could not connect to that room.';
        peer.destroy();
        peer = null;
        btnJoin.disabled = false;
      });

    } catch (err) {
      console.error(err);
      joinError.textContent = 'Connection failed. Try again.';
      btnJoin.disabled = false;
    }
  }

  btnJoin.addEventListener('click', joinRoom);
  inputCode.addEventListener('keydown', e => { if (e.key === 'Enter') joinRoom(); });
  inputCode.addEventListener('input', () => {
    inputCode.value = inputCode.value.toUpperCase();
    joinError.textContent = '';
  });

  // ═══════════════ LEAVE ═══════════════
  btnLeave.addEventListener('click', leaveRoom);

  // ═══════════════ COPY CODE ═══════════════
  roomCodeChip.addEventListener('click', () => {
    if (roomCode) {
      navigator.clipboard.writeText(roomCode).then(() => toast('Code copied!', 'success'));
    }
  });

  // ═══════════════ TYPE TABS ═══════════════
  composeTabs.forEach(tab => {
    tab.addEventListener('click', () => {
      composeTabs.forEach(t => t.classList.remove('active'));
      tab.classList.add('active');
      currentType = tab.dataset.type;
      
      if (currentType === 'file') {
        itemContent.style.display = 'none';
        itemFileWrapper.style.display = 'flex';
      } else {
        itemContent.style.display = '';
        itemFileWrapper.style.display = 'none';
        const ph = currentType === 'password' ? 'Enter password or secret...'
                 : currentType === 'code'     ? 'Paste code snippet...'
                 : 'Type or paste content here...';
        itemContent.placeholder = ph;
        itemContent.style.fontFamily = currentType === 'text' ? 'var(--sans)' : 'var(--mono)';
      }
    });
  });

  // ═══════════════ FILE INPUT HANDLING ═══════════════
  itemFile.addEventListener('change', () => {
    if (itemFile.files.length > 0) {
      selectedFileName.textContent = itemFile.files[0].name;
    } else {
      selectedFileName.textContent = '';
    }
  });
  itemFileWrapper.addEventListener('dragover', (e) => {
    e.preventDefault();
    itemFileWrapper.classList.add('dragover');
  });
  itemFileWrapper.addEventListener('dragleave', () => {
    itemFileWrapper.classList.remove('dragover');
  });
  itemFileWrapper.addEventListener('drop', (e) => {
    e.preventDefault();
    itemFileWrapper.classList.remove('dragover');
    if (e.dataTransfer.files.length > 0) {
      itemFile.files = e.dataTransfer.files;
      selectedFileName.textContent = itemFile.files[0].name;
    }
  });

  // ═══════════════ SEND ITEM ═══════════════
  function sendItem() {
    let content, fileObj = null;

    if (currentType === 'file') {
      fileObj = itemFile.files[0];
      if (!fileObj) { toast('Please select a file.', 'error'); return; }
      if (fileObj.size > 20 * 1024 * 1024) { toast('File too large (Max 20MB)', 'error'); return; }
      content = fileObj;
    } else {
      content = itemContent.value.trim();
      if (!content) { toast('Enter some content first.', 'error'); return; }
    }

    const item = {
      id: Date.now() + '-' + Math.random().toString(36).slice(2, 8),
      type: currentType,
      content,
      fileName: fileObj ? fileObj.name : null,
      fileType: fileObj ? fileObj.type : null,
      fileSize: fileObj ? fileObj.size : null,
      label: itemLabel.value.trim(),
      isMine: true,
      timestamp: Date.now(),
    };

    items.push(item);
    renderItem(item);
    resetExpiry();

    // Send to peer
    if (conn && conn.open) {
      const peerItem = { ...item, isMine: false };
      conn.send({ type: 'new-item', item: peerItem });
    }

    if (currentType === 'file') {
      itemFile.value = '';
      selectedFileName.textContent = '';
    } else {
      itemContent.value = '';
    }
    itemLabel.value = '';
  }

  btnSend.addEventListener('click', sendItem);
  itemContent.addEventListener('keydown', e => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) sendItem();
  });

  // ═══════════════ CLEAR ALL ═══════════════
  btnClearAll.addEventListener('click', () => {
    items = [];
    clearAllItems();
    if (conn && conn.open) conn.send({ type: 'clear-all' });
  });

  // ═══════════════ RENDERING ═══════════════
  function renderAllItems() {
    feedList.querySelectorAll('.item-card').forEach(el => el.remove());
    items.forEach(item => renderItem(item));
    checkEmpty();
  }

  function renderItem(item) {
    emptyState.style.display = 'none';

    const card = document.createElement('div');
    card.className = 'item-card';
    card.id = `item-${item.id}`;

    const time = new Date(item.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    let bodyClass = 'item-body';
    let bodyHTML = '';

    if (item.type === 'file') {
      const blobUrl = URL.createObjectURL(new Blob([item.content], { type: item.fileType }));
      const isImg = item.fileType && item.fileType.startsWith('image/');
      const sizeStr = (item.fileSize / 1024 / 1024).toFixed(2) + ' MB';
      
      bodyClass = 'item-body-file';
      bodyHTML = `
        <div class="file-item-display">
          ${isImg ? `<img src="${blobUrl}" class="file-preview-img" alt="${esc(item.fileName)}">` : ''}
          <div class="file-details">
            <span class="file-name-text">${esc(item.fileName)}</span>
            <span class="file-size-text">${sizeStr}</span>
          </div>
          <a href="${blobUrl}" download="${esc(item.fileName)}" class="btn btn-accent btn-sm btn-download">
             <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg> Download
          </a>
        </div>
      `;
    } else {
      bodyHTML = esc(item.content);
      const masked = '•'.repeat(Math.min(item.content.length, 30));

      if (item.type === 'password') {
        bodyClass += ' item-body-password';
        bodyHTML = `<span class="pw-hidden">${masked}</span><span class="pw-visible" style="display:none">${esc(item.content)}</span>`;
      } else if (item.type === 'code') {
        bodyClass = 'item-body item-body-code';
      }
    }

    card.innerHTML = `
      <div class="item-top">
        <div class="item-meta">
          <span class="type-tag type-tag-${item.type}">${item.type}</span>
          ${item.label ? `<span class="item-label-text">${esc(item.label)}</span>` : ''}
          <span class="item-time-text">${time}</span>
        </div>
        <div class="item-actions">
          <button class="icon-btn copy-btn" title="Copy" type="button" data-content="${encodeURIComponent(item.content)}">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1"/></svg>
          </button>
          <button class="icon-btn del-btn" title="Delete" type="button" data-id="${item.id}">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a2 2 0 012-2h4a2 2 0 012 2v2"/></svg>
          </button>
        </div>
      </div>
      <div class="${bodyClass}">${bodyHTML}</div>
      ${item.type === 'password' ? `<button class="pwd-toggle" type="button"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg> Show</button>` : ''}
      <div class="item-sender ${item.isMine ? 'is-me' : ''}">${item.isMine ? 'Sent by you' : 'Received'}</div>
    `;

    // Events
    card.querySelector('.copy-btn')?.addEventListener('click', e => {
      navigator.clipboard.writeText(decodeURIComponent(e.currentTarget.dataset.content))
        .then(() => toast('Copied!', 'success'));
    });

    card.querySelector('.del-btn')?.addEventListener('click', e => {
      const id = e.currentTarget.dataset.id;
      items = items.filter(i => i.id !== id);
      removeItemEl(id);
      if (conn && conn.open) conn.send({ type: 'delete-item', id });
    });

    card.querySelector('.pwd-toggle')?.addEventListener('click', e => {
      const btn = e.currentTarget;
      const hidden  = card.querySelector('.pw-hidden');
      const visible = card.querySelector('.pw-visible');
      const show = visible.style.display === 'none';
      hidden.style.display  = show ? 'none' : '';
      visible.style.display = show ? '' : 'none';
      btn.innerHTML = show
        ? '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M17.94 17.94A10.07 10.07 0 0112 20c-7 0-11-8-11-8a18.45 18.45 0 015.06-5.94M9.9 4.24A9.12 9.12 0 0112 4c7 0 11 8 11 8a18.5 18.5 0 01-2.16 3.19m-6.72-1.07a3 3 0 11-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/></svg> Hide'
        : '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg> Show';
    });

    feedList.appendChild(card);
    card.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  function removeItemEl(id) {
    const el = document.getElementById(`item-${id}`);
    if (el) {
      el.classList.add('removing');
      setTimeout(() => { el.remove(); checkEmpty(); }, 250);
    }
  }

  function clearAllItems() {
    feedList.querySelectorAll('.item-card').forEach(el => {
      el.classList.add('removing');
      setTimeout(() => el.remove(), 250);
    });
    setTimeout(checkEmpty, 300);
  }

  function checkEmpty() {
    emptyState.style.display = feedList.querySelectorAll('.item-card').length > 0 ? 'none' : '';
  }

  // ═══════════════ EXPIRED MODAL ═══════════════
  btnGoHome.addEventListener('click', () => {
    modalExpired.classList.remove('active');
    leaveRoom();
  });

  // ═══════════════ TOAST ═══════════════
  function toast(msg, type = 'success') {
    const el = document.createElement('div');
    el.className = `toast toast-${type}`;
    el.textContent = msg;
    toastContainer.appendChild(el);
    setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 200); }, 3500);
  }

  // ═══════════════ UTIL ═══════════════
  function esc(str) {
    const d = document.createElement('div');
    d.textContent = str;
    return d.innerHTML;
  }
})();
