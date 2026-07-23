async function postToInstagram(imageUrl, caption) {
  const base = `https://graph.facebook.com/v20.0/${process.env.IG_USER_ID}`;
  const token = process.env.IG_ACCESS_TOKEN;

  const createRes = await fetch(
    `${base}/media?image_url=${encodeURIComponent(imageUrl)}&caption=${encodeURIComponent(caption)}&access_token=${token}`,
    { method: 'POST' }
  );
  const { id: containerId } = await createRes.json();

  const publishRes = await fetch(
    `${base}/media_publish?creation_id=${containerId}&access_token=${token}`,
    { method: 'POST' }
  );
  const { id: mediaId } = await publishRes.json();

  return `https://www.instagram.com/p/${mediaId}/`;
}

module.exports = { postToInstagram };