const { WebSocketServer } = require('ws');
const { TikTokLiveConnection } = require('tiktok-live-connector');

// Mets ici ton pseudo TikTok sans le @
const TIKTOK_USERNAME = 'achillebxssbxss';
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

if (!TIKTOK_USERNAME || TIKTOK_USERNAME === 'TON_PSEUDO_TIKTOK') {
  console.warn('Remplace TIKTOK_USERNAME dans server.js par ton pseudo TikTok sans @.');
} else {
  const tikTokLive = new TikTokLiveConnection(TIKTOK_USERNAME, {
    processInitialData: false,
    enableExtendedGiftInfo: true
  });

  tikTokLive.connect().then((state) => {
    console.log(`Connecté au TikTok Live de @${TIKTOK_USERNAME} (room ${state.roomId})`);
  }).catch((error) => {
    console.error(`Connexion TikTok Live impossible: ${error.message}`);
  });

  tikTokLive.on('chat', (data) => {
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

  tikTokLive.on('gift', (data) => {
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

  tikTokLive.on('disconnected', () => {
    console.log(`Déconnecté du TikTok Live de @${TIKTOK_USERNAME}`);
  });

  tikTokLive.on('error', (error) => {
    console.error('Erreur TikTok Live:', error?.message || String(error || 'Erreur inconnue'));
  });

  process.once('SIGINT', () => {
    try {
      tikTokLive.disconnect();
    } catch (error) {
      console.error('Erreur lors de la déconnexion TikTok:', error.message);
    } finally {
      wss.close();
      process.exit(0);
    }
  });
}

console.log(`Serveur WebSocket local démarré sur ws://localhost:${PORT}`);
