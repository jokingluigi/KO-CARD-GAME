// 게임 서버 주소. 운영 사이트를 그대로 띄우므로 카드·계정·대전은 웹과 완전히 같다.
module.exports = {
  GAME_URL: process.env.KO_GAME_URL || 'https://ko-card-game-vr69.onrender.com/',
  ALLOWED_HOSTS: ['ko-card-game-vr69.onrender.com', 'ko-card-game.onrender.com'],
};
