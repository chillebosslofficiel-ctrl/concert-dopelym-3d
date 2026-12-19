const { WebSocketServer } = require('ws');
const { TikTokLiveConnection } = require('tiktok-live-connector');

// Mets ici ton pseudo TikTok sans le @
const TIKTOK_USERNAME = 'achillebxssbxss';
const USE_MOCK_FALLBACK = true;
const PORT = 8765;

const wss = new WebSocketServer({ port: PORT });

function broadcast(payload) {
  const message = JSON.stringify(payload);
  wss.clients.forEach((client) => {
    if (client.readyState === 1) {
      client.send(message);
    }
  });
  console.log(message);
}

function getUserData(data) {
  return data.user || data;
}

function getUserName(data) {
  const user = getUserData(data);
  return String(user.uniqueId || user.nickname || 'Spectateur_TikTok').trim();
}

function getAvatar(data) {
  const user = getUserData(data);
  return user.profilePictureUrl
    || user.profilePicture?.url
    || data.profilePictureUrl
    || '';
}

function getTierAndFlowers(diamondValue) {
  const diamonds = Number(diamondValue || 0);
  if (diamonds >= 20) return { tier: 'VVIP', flowers: 20 };
  if (diamonds >= 10) return { tier: 'VIP', flowers: 10 };
  return { tier: 'STANDARD', flowers: 5 };
}

wss.on('connection', (socket) => {
  console.log('Client WebSocket connecté');

  socket.send(JSON.stringify({
    type: 'chat',
    user: 'Serveur_Dopelym',
    comment: 'Relais TikTok Live connecté',
    tier: 'VVIP',
    flowers: 20,
    gender: 'auto',
    avatar: ''
  }));

  socket.on('close', () => console.log('Client WebSocket déconnecté'));
  socket.on('error', (error) => console.error('Erreur WebSocket:', error.message));
});

let tikTokLive = null;
let reconnectAttempt = 0;
let reconnectTimer = null;
let mockTimer = null;
let mockFallbackActive = false;

const mockUsers = ['Awa_VIP', 'Moussa226', 'Fatim_225', 'DjenebaLive', 'Kader_Bobo', 'Aminata225'];
const mockComments = [
  'Bonjour DØPELYM !',
  'DJ mets le feu !',
  'Qui est prêt pour la VIP ?',
  'On arrive au concert !',
  'Bouaké est avec toi !'
];

function randomItem(items) {
  return items[Math.floor(Math.random() * items.length)];
}

function stopMockFallback() {
  if (mockTimer) clearInterval(mockTimer);
  mockTimer = null;
  mockFallbackActive = false;
}

function startMockFallback(reason) {
  if (!USE_MOCK_FALLBACK || mockFallbackActive) return;
  mockFallbackActive = true;
  console.warn(`⚠️ Repli de test actif: ${reason}`);
  console.log('🎭 FLUX ACTUEL: ÉVÉNEMENTS DE TEST');

  mockTimer = setInterval(() => {
    const gift = Math.random() < 0.35;
    let tier = 'STANDARD';
    let flowers = 5;

    if (gift) {
      const roll = Math.random();
      tier = roll > 0.75 ? 'VVIP' : roll > 0.45 ? 'VIP' : 'STANDARD';
      flowers = tier === 'VVIP' ? 20 : tier === 'VIP' ? 10 : 5;
    }

    broadcast({
      type: gift ? 'gift' : 'chat',
      user: randomItem(mockUsers),
      comment: gift
        ? `A offert ${randomItem(['Rose', 'Couronne', 'Micro', 'Lion'])} !`
        : randomItem(mockComments),
      tier,
      flowers,
      gender: Math.random() < 0.5 ? 'F' : 'M',
      avatar: ''
    });
  }, 3000);
}

function getErrorCode(error) {
  return String(error?.code || error?.info?.code || error?.errMsg || error?.message || '').toUpperCase();
}

function scheduleReconnect(reason) {
  if (reconnectTimer) clearTimeout(reconnectTimer);

  const delay = Math.min(30000, 3000 * (2 ** reconnectAttempt));
  reconnectAttempt += 1;
  startMockFallback(reason);

  console.warn(`Nouvelle tentative TikTok dans ${delay / 1000}s (${reason})`);
  reconnectTimer = setTimeout(connectTikTokLive, delay);
}

function registerTikTokEvents(connection) {
  connection.on('chat', (data) => {
    try {
      broadcast({
        type: 'chat',
        user: getUserName(data || {}),
        comment: String(data?.comment || ''),
        tier: 'STANDARD',
        flowers: 0,
        gender: 'auto',
        avatar: getAvatar(data || {})
      });
    } catch (error) {
      console.error('Erreur lors du traitement d’un commentaire TikTok:', error.message);
    }
  });

  connection.on('gift', (data) => {
    try {
      const repeatCount = Number(data?.repeatCount !== undefined ? data.repeatCount : 1);
      const diamondCount = Number(data?.gift?.diamondCount || data?.diamondCount || data?.diamondCountPerGift || 0);
      const giftValue = diamondCount * repeatCount;
      const { tier, flowers } = getTierAndFlowers(giftValue);

      broadcast({
        type: 'gift',
        user: getUserName(data || {}),
        comment: `A offert ${data?.giftName || data?.gift?.name || 'un cadeau'} !`,
        tier,
        flowers,
        gender: 'auto',
        avatar: getAvatar(data || {})
      });
    } catch (error) {
      console.error('Erreur lors du traitement d’un cadeau TikTok:', error.message);
    }
  });

  connection.on('disconnected', () => {
    console.warn(`Déconnecté du TikTok Live de @${TIKTOK_USERNAME}`);
    scheduleReconnect('Connexion TikTok hors ligne');
  });

  connection.on('error', (error) => {
    const code = getErrorCode(error);
    if (code.includes('DEVICE_BLOCKED')) {
      console.error('🚫 TikTok Live: DEVICE_BLOCKED. Le WebSocket reste actif; vérification automatique en cours.');
    } else {
      console.error('Erreur TikTok Live:', error?.message || String(error || 'Erreur inconnue'));
    }
  });
}

function connectTikTokLive() {
  if (!TIKTOK_USERNAME || TIKTOK_USERNAME === 'TON_PSEUDO_TIKTOK') {
    console.warn('Remplace TIKTOK_USERNAME dans server.js par ton pseudo TikTok sans @.');
    startMockFallback('Pseudo TikTok non configuré');
    return;
  }

  if (reconnectTimer) clearTimeout(reconnectTimer);
  reconnectTimer = null;

  tikTokLive = new TikTokLiveConnection(TIKTOK_USERNAME, {
    processInitialData: false,
    enableExtendedGiftInfo: true
  });

  registerTikTokEvents(tikTokLive);

  tikTokLive.connect().then((state) => {
    reconnectAttempt = 0;
    stopMockFallback();
    console.log(`✅ FLUX ACTUEL: VRAI LIVE TikTok de @${TIKTOK_USERNAME} (room ${state.roomId})`);
  }).catch((error) => {
    const code = getErrorCode(error);
    if (code.includes('DEVICE_BLOCKED')) {
      console.error('🚫 TikTok Live: DEVICE_BLOCKED. Aucun crash du serveur WebSocket.');
      scheduleReconnect('DEVICE_BLOCKED');
    } else {
      console.error(`Connexion TikTok Live impossible: ${error?.message || error}`);
      scheduleReconnect('Erreur réseau ou Live hors ligne');
    }
  });
}

if (TIKTOK_USERNAME && TIKTOK_USERNAME !== 'TON_PSEUDO_TIKTOK') {
  connectTikTokLive();
} else {
  console.warn('Remplace TIKTOK_USERNAME dans server.js par ton pseudo TikTok sans @.');
  startMockFallback('Pseudo TikTok non configuré');
}

process.once('SIGINT', () => {
  try {
    if (tikTokLive) tikTokLive.disconnect();
  } catch (error) {
    console.error('Erreur lors de la déconnexion TikTok:', error.message);
  } finally {
    if (mockTimer) clearInterval(mockTimer);
    wss.close();
    process.exit(0);
  }
});

console.log(`Serveur WebSocket local démarré sur ws://localhost:${PORT}`);
