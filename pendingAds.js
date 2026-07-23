const pendingAds = new Map();

function storePendingAd(id, { imageUrl, caption }) {
  pendingAds.set(id, { imageUrl, caption });
}

function getPendingAd(id) {
  return pendingAds.get(id);
}

module.exports = { storePendingAd, getPendingAd };