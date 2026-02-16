(function () {
  'use strict';

  const CHOICES = { scissors: '剪刀', rock: '石頭', paper: '布' };
  const JOIN_COUNTDOWN = 15;
  const CHOOSE_COUNTDOWN = 5;
  const CHANNEL = 'stonegame';

  let myUser = null;
  let onlineUsers = [];
  let games = [];
  let currentGame = null;
  let broadcast = null;
  let tickTimer = null;

  const $ = (id) => document.getElementById(id);
  const qs = (sel) => document.querySelector(sel);
  const qsAll = (sel) => document.querySelectorAll(sel);

  function show(el, visible) {
    if (typeof el === 'string') el = $(el);
    if (!el) return;
    el.classList.toggle('hidden', !visible);
  }

  function setText(el, text) {
    if (typeof el === 'string') el = $(el);
    if (!el) return;
    el.textContent = text;
  }

  function initBroadcast() {
    try {
      broadcast = new BroadcastChannel(CHANNEL);
      broadcast.onmessage = (e) => handleMessage(e.data);
    } catch (_) {
      broadcast = null;
    }
  }

  function send(msg) {
    if (broadcast) broadcast.postMessage(msg);
  }

  function handleMessage(data) {
    switch (data.type) {
      case 'user_online':
        addOnlineUser(data.user);
        break;
      case 'user_offline':
        removeOnlineUser(data.userId);
        break;
      case 'game_created':
        addGame(data.game);
        break;
      case 'game_joined':
        if (data.gameId && currentGame && currentGame.id === data.gameId) {
          currentGame.participants = data.participants || currentGame.participants;
          renderGameStatus();
          if (currentGame.host?.id === myUser?.id) {
            send({ type: 'tick', gameId: data.gameId, phase: currentGame.phase, secondsLeft: currentGame.secondsLeft });
          }
        }
        break;
      case 'tick':
        if (currentGame && currentGame.id === data.gameId) {
          currentGame.phase = data.phase;
          currentGame.secondsLeft = data.secondsLeft;
          renderCountdown();
          if (data.phase === 'choosing') renderCardArea();
          if (data.phase === 'result') {
            currentGame.result = data.result;
            currentGame.choices = data.choices || {};
            showResult();
          }
        }
        break;
      case 'phase':
        if (currentGame && currentGame.id === data.gameId) {
          currentGame.phase = data.phase;
          currentGame.secondsLeft = data.secondsLeft ?? 0;
          renderCountdown();
          renderCardArea();
          if (data.phase === 'result') {
            currentGame.result = data.result;
            currentGame.choices = data.choices || {};
            showResult();
          }
        }
        break;
      case 'choice':
        if (currentGame && currentGame.id === data.gameId && currentGame.choices) {
          currentGame.choices[data.userId] = data.choice;
        }
        break;
      case 'result':
        if (currentGame && currentGame.id === data.gameId) {
          currentGame.phase = 'result';
          currentGame.result = data.result;
          currentGame.choices = data.choices || {};
          showResult();
          addHistory(currentGame, data.result);
        }
        break;
      default:
        break;
    }
  }

  function addOnlineUser(user) {
    if (!user || user.id === myUser?.id) return;
    if (!onlineUsers.find(u => u.id === user.id)) {
      onlineUsers.push(user);
      renderUsersList();
    }
  }

  function removeOnlineUser(userId) {
    onlineUsers = onlineUsers.filter(u => u.id !== userId);
    renderUsersList();
  }

  function addGame(game) {
    if (!games.find(g => g.id === game.id)) {
      games.push({
        id: game.id,
        host: game.host || {},
        startTime: game.startTime || Date.now(),
        phase: 'joining',
        secondsLeft: game.secondsLeft ?? JOIN_COUNTDOWN,
      });
      renderJoinPrompt();
      renderJoinModalList();
    }
  }

  function removeGame(gameId) {
    games = games.filter(g => g.id !== gameId);
    renderJoinPrompt();
    renderJoinModalList();
  }

  function randomId() {
    return Math.random().toString(36).slice(2, 10);
  }

  function getMyUser() {
    if (myUser) return myUser;
    const name = localStorage.getItem('stonegame_name') || '訪客';
    const id = localStorage.getItem('stonegame_id') || randomId();
    myUser = { id, name, avatar: '' };
    return myUser;
  }

  function setMyUser(name) {
    const id = localStorage.getItem('stonegame_id') || randomId();
    localStorage.setItem('stonegame_id', id);
    localStorage.setItem('stonegame_name', name || '訪客');
    myUser = { id, name: name || '訪客', avatar: '' };
    return myUser;
  }

  function renderUserBar() {
    const u = getMyUser();
    setText('userName', u.name);
    const av = $('userAvatar');
    if (av) {
      av.src = u.avatar || '';
      av.alt = u.name;
      if (!u.avatar) {
        av.classList.add('placeholder');
        av.textContent = (u.name || '?').slice(0, 1);
      } else {
        av.classList.remove('placeholder');
        av.textContent = '';
      }
    }
    show('btnLineLogin', !myUser || !localStorage.getItem('stonegame_name'));
  }

  function openLoginModal() {
    $('inputDisplayName').value = getMyUser().name || '玩家一';
    show('loginModal', true);
  }

  function confirmLogin() {
    const name = (qs('#inputDisplayName') && qs('#inputDisplayName').value.trim()) || '玩家一';
    setMyUser(name);
    renderUserBar();
    show('loginModal', false);
    send({ type: 'user_online', user: getMyUser() });
    renderUsersList();
  }

  function startHost() {
    if (!getMyUser().name || getMyUser().name === '未登入') {
      openLoginModal();
      return;
    }
    const gameId = randomId();
    const host = getMyUser();
    const game = {
      id: gameId,
      host: { id: host.id, name: host.name, avatar: host.avatar },
      participants: [{ id: host.id, name: host.name, avatar: host.avatar }],
      phase: 'joining',
      secondsLeft: JOIN_COUNTDOWN,
      choices: {},
      result: null,
      startTime: Date.now(),
    };
    currentGame = game;
    games = games.filter(g => g.id !== gameId);
    send({ type: 'game_created', game: { id: game.id, host: game.host, startTime: game.startTime } });
    renderGameStatus();
    renderCountdown();
    show('countdownJoin', true);
    show('countdownChoose', false);
    show('gameResult', false);
    renderCardArea();

    let secondsLeft = JOIN_COUNTDOWN;
    tickTimer = setInterval(() => {
      secondsLeft--;
      currentGame.secondsLeft = secondsLeft;
      send({ type: 'tick', gameId, phase: 'joining', secondsLeft });
      renderCountdown();
      if (secondsLeft <= 0) {
        clearInterval(tickTimer);
        startChoosingPhase();
      }
    }, 1000);
  }

  function startChoosingPhase() {
    if (!currentGame) return;
    currentGame.phase = 'choosing';
    currentGame.secondsLeft = CHOOSE_COUNTDOWN;
    currentGame.choices = {};
    show('countdownJoin', false);
    show('countdownChoose', true);
    renderCardArea();
    send({ type: 'phase', gameId: currentGame.id, phase: 'choosing', secondsLeft: CHOOSE_COUNTDOWN });

    let secondsLeft = CHOOSE_COUNTDOWN;
    tickTimer = setInterval(() => {
      secondsLeft--;
      currentGame.secondsLeft = secondsLeft;
      send({ type: 'tick', gameId: currentGame.id, phase: 'choosing', secondsLeft });
      renderCountdown();
      if (secondsLeft <= 0) {
        clearInterval(tickTimer);
        resolveGame();
      }
    }, 1000);
  }

  function resolveGame() {
    if (!currentGame) return;
    const choices = currentGame.choices;
    const participants = currentGame.participants || [];
    const ids = participants.map(p => p.id);
    const c1 = choices[ids[0]];
    const c2 = choices[ids[1]];
    let result;
    if (!c1 || !c2) {
      result = { winner: null, text: '有人未出牌，本局不計' };
    } else if (c1 === c2) {
      result = { winner: null, text: '平手！' };
    } else {
      const win = (c1 === 'scissors' && c2 === 'paper') || (c1 === 'rock' && c2 === 'scissors') || (c1 === 'paper' && c2 === 'rock');
      result = {
        winner: win ? ids[0] : ids[1],
        loser: win ? ids[1] : ids[0],
        text: win ? `${participants[0].name} 贏！` : `${participants[1]?.name || '對方'} 贏！`,
        choices: { [ids[0]]: c1, [ids[1]]: c2 },
      };
    }
    currentGame.phase = 'result';
    currentGame.result = result;
    currentGame.choices = choices;
    send({ type: 'result', gameId: currentGame.id, result, choices: currentGame.choices });
    showResult();
    addHistory(currentGame, result);
  }

  function showResult() {
    if (!currentGame || !currentGame.result) return;
    show('countdownChoose', false);
    const res = currentGame.result;
    const resultEl = $('gameResult');
    resultEl.textContent = res.text;
    resultEl.className = 'game-result';
    if (res.winner === myUser?.id) resultEl.classList.add('win');
    else if (res.loser === myUser?.id) resultEl.classList.add('lose');
    else resultEl.classList.add('draw');
    show('gameResult', true);
    renderCardArea();
  }

  function addHistory(game, result) {
    const key = 'stonegame_history';
    let list = [];
    try {
      list = JSON.parse(localStorage.getItem(key) || '[]');
    } catch (_) {}
    const hostId = game.host?.id;
    const oneHourAgo = Date.now() - 60 * 60 * 1000;
    list = list.filter(r => r.hostId === hostId && r.time > oneHourAgo);
    list.unshift({
      gameId: game.id,
      hostId,
      hostName: game.host?.name,
      time: Date.now(),
      result: result?.text || '—',
    });
    localStorage.setItem(key, JSON.stringify(list.slice(0, 50)));
    renderHistoryList();
  }

  function renderGameStatus() {
    const el = $('gameStatus');
    if (!currentGame) {
      setText(el, '尚未加入或開局');
      return;
    }
    const host = currentGame.host;
    const isHost = host && host.id === myUser?.id;
    if (currentGame.phase === 'joining') {
      setText(el, isHost ? '你開的局，等待其他人加入…' : `你加入的對局 · 由 ${host?.name || '?'} 開局`);
    } else if (currentGame.phase === 'choosing') {
      setText(el, '請在時間內選擇：剪刀 / 石頭 / 布');
    } else if (currentGame.phase === 'result') {
      setText(el, `對局結束 · 由 ${host?.name || '?'} 開局`);
    } else {
      setText(el, `由 ${host?.name || '?'} 開局`);
    }
  }

  function renderCountdown() {
    if (!currentGame) return;
    show('countdownJoin', false);
    show('countdownChoose', false);
    if (currentGame.phase === 'joining' && currentGame.secondsLeft != null) {
      setText('countdownJoin', String(currentGame.secondsLeft));
      show('countdownJoin', true);
    } else if (currentGame.phase === 'choosing' && currentGame.secondsLeft != null) {
      setText('countdownChoose', String(currentGame.secondsLeft));
      show('countdownChoose', true);
    }
  }

  function renderCardArea() {
    const area = $('cardArea');
    if (!area) return;
    const canChoose = currentGame && currentGame.phase === 'choosing' && currentGame.secondsLeft != null && currentGame.secondsLeft > 0;
    qsAll('.card').forEach((card) => {
      card.disabled = !canChoose;
      card.classList.toggle('selected', currentGame?.choices?.[myUser?.id] === card.dataset.choice);
    });
  }

  function pickCard(choice) {
    if (!currentGame || currentGame.phase !== 'choosing' || currentGame.secondsLeft <= 0) return;
    currentGame.choices = currentGame.choices || {};
    currentGame.choices[myUser.id] = choice;
    send({ type: 'choice', gameId: currentGame.id, userId: myUser.id, choice });
    renderCardArea();
  }

  function joinGame(gameId) {
    const game = games.find(g => g.id === gameId);
    if (!game || !getMyUser().name) {
      openLoginModal();
      return;
    }
    show('joinModal', false);
    currentGame = {
      id: game.id,
      host: game.host,
      participants: [...(game.participants || [game.host]), getMyUser()],
      phase: 'joining',
      secondsLeft: game.secondsLeft ?? JOIN_COUNTDOWN,
      choices: {},
      result: null,
      startTime: game.startTime,
    };
    send({ type: 'game_joined', gameId: currentGame.id, participants: currentGame.participants });
    renderGameStatus();
    renderCountdown();
    show('countdownJoin', true);
    show('countdownChoose', false);
    show('gameResult', false);
    renderCardArea();
    games = games.filter(g => g.id !== gameId);
    renderJoinPrompt();
  }

  function openJoinModal() {
    if (!getMyUser().name || getMyUser().name === '未登入') {
      openLoginModal();
      return;
    }
    renderJoinModalList();
    show('joinModal', true);
  }

  function renderJoinModalList() {
    const ul = $('joinModalList');
    if (!ul) return;
    ul.innerHTML = '';
    games.filter(g => g.phase === 'joining' || !g.phase).forEach((g) => {
      const li = document.createElement('li');
      li.innerHTML = `<span>由 ${g.host?.name || '?'} 開局</span><button type="button" class="join-game-btn" data-game-id="${g.id}">加入</button>`;
      li.querySelector('button').addEventListener('click', () => joinGame(g.id));
      ul.appendChild(li);
    });
    if (ul.children.length === 0) {
      ul.innerHTML = '<li style="list-style:none;color:var(--text-dim)">目前沒有可加入的對局</li>';
    }
  }

  function renderJoinPrompt() {
    const prompt = $('joinPrompt');
    const list = $('gameList');
    if (!list) return;
    list.innerHTML = '';
    const available = games.filter(g => g.phase === 'joining' || !g.phase);
    if (available.length === 0) {
      show(prompt, false);
      return;
    }
    show(prompt, true);
    available.forEach((g) => {
      const li = document.createElement('li');
      li.innerHTML = `<span>由 ${g.host?.name || '?'} 開局</span><button type="button" class="join-game-btn" data-game-id="${g.id}">加入</button>`;
      li.querySelector('button').addEventListener('click', () => joinGame(g.id));
      list.appendChild(li);
    });
  }

  function renderUsersList() {
    const ul = $('usersList');
    if (!ul) return;
    ul.innerHTML = '';
    const all = [getMyUser(), ...onlineUsers].filter(Boolean);
    all.forEach((u) => {
      const li = document.createElement('li');
      const name = u.name || '?';
      const av = u.avatar ? `<img class="avatar" src="${u.avatar}" alt="">` : `<span class="avatar placeholder">${name.slice(0, 1)}</span>`;
      li.innerHTML = `${av}<span>${name}${u.id === myUser?.id ? ' (我)' : ''}</span>`;
      ul.appendChild(li);
    });
  }

  function renderHistoryList() {
    const ul = $('historyList');
    if (!ul) return;
    ul.innerHTML = '';
    let list = [];
    try {
      list = JSON.parse(localStorage.getItem('stonegame_history') || '[]');
    } catch (_) {}
    const hostId = currentGame?.host?.id;
    const oneHourAgo = Date.now() - 60 * 60 * 1000;
    list = (list.filter((r) => r.time > oneHourAgo));
    if (hostId) list = list.filter((r) => r.hostId === hostId);
    list.slice(0, 10).forEach((r) => {
      const li = document.createElement('li');
      const time = new Date(r.time).toLocaleTimeString('zh-TW', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
      li.innerHTML = `<span class="record">${time}</span> ${r.result}`;
      ul.appendChild(li);
    });
    if (ul.children.length === 0) {
      ul.innerHTML = '<li class="record">本局主一小時內尚無紀錄</li>';
    }
  }

  function bindUi() {
    $('btnLineLogin')?.addEventListener('click', openLoginModal);
    $('btnConfirmLogin')?.addEventListener('click', confirmLogin);
    $('btnHost')?.addEventListener('click', startHost);
    $('btnJoin')?.addEventListener('click', openJoinModal);
    $('btnCloseJoinModal')?.addEventListener('click', () => show('joinModal', false));

    qsAll('.card').forEach((card) => {
      card.addEventListener('click', () => pickCard(card.dataset.choice));
    });
  }

  function init() {
    initBroadcast();
    getMyUser();
    renderUserBar();
    renderUsersList();
    renderJoinPrompt();
    renderHistoryList();
    renderGameStatus();
    bindUi();

    if (myUser && myUser.name && myUser.name !== '未登入') {
      send({ type: 'user_online', user: getMyUser() });
    }
  }

  init();
})();
