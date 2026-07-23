require('dotenv').config();
const { App } = require('@slack/bolt');
const { randomUUID } = require('crypto');
const { createFloraJob, pollFloraJob, loadStyles, saveStyles } = require('./flora');
const { postToInstagram } = require('./instagram');
const { storePendingAd, getPendingAd } = require('./pendingAds');

const app = new App({
  token: process.env.SLACK_BOT_TOKEN,
  signingSecret: process.env.SLACK_SIGNING_SECRET,
});

async function handleCreateAd(styleName, ack, respond, command, client) {
  await ack();
  await respond(`Generating ${styleName} ad...`);
  runPipeline(styleName, command.channel_id, client).catch((err) => {
    console.error(err);
    client.chat.postMessage({ channel: command.channel_id, text: `Failed: ${err.message}` });
  });
}

app.command('/create-ad-sporty', async ({ ack, respond, command, client }) => {
  await handleCreateAd('sporty', ack, respond, command, client);
});

app.command('/create-ad-casual', async ({ ack, respond, command, client }) => {
  await handleCreateAd('casual', ack, respond, command, client);
});

app.command('/create-ad-luxury', async ({ ack, respond, command, client }) => {
  await handleCreateAd('luxury', ack, respond, command, client);
});

async function runPipeline(styleName, channelId, client) {
  const job = await createFloraJob(styleName);
  const { imageUrl, caption } = await pollFloraJob(job.poll_url);

  const adId = randomUUID();
  storePendingAd(adId, { imageUrl, caption });

  await client.chat.postMessage({
    channel: channelId,
    text: 'Ad ready for review',
    blocks: [
      { type: 'image', image_url: imageUrl, alt_text: 'Generated ad' },
      { type: 'section', text: { type: 'mrkdwn', text: `*Caption:*\n${caption}` } },
      {
        type: 'actions',
        elements: [
          { type: 'button', text: { type: 'plain_text', text: 'Approve & Post' }, style: 'primary', action_id: 'approve_ad', value: adId },
          { type: 'button', text: { type: 'plain_text', text: 'Reject' }, style: 'danger', action_id: 'reject_ad', value: adId },
        ],
      },
    ],
  });
}

app.action('approve_ad', async ({ ack, body, client, action }) => {
  await ack();
  const ad = getPendingAd(action.value);
  if (!ad) {
    return client.chat.postMessage({ channel: body.channel.id, thread_ts: body.message.ts, text: 'This ad has expired or was already handled.' });
  }

  await client.chat.postMessage({ channel: body.channel.id, thread_ts: body.message.ts, text: 'Posting to Instagram...' });

  try {
    const permalink = await postToInstagram(ad.imageUrl, ad.caption);
    await client.chat.postMessage({ channel: body.channel.id, thread_ts: body.message.ts, text: `Posted! ${permalink}` });
  } catch (err) {
    await client.chat.postMessage({ channel: body.channel.id, thread_ts: body.message.ts, text: `Failed to post: ${err.message}` });
  }
});

app.action('reject_ad', async ({ ack, body, client }) => {
  await ack();
  await client.chat.postMessage({ channel: body.channel.id, thread_ts: body.message.ts, text: 'Rejected — no post made.' });
});

// /set-style-image sporty reference-1 https://...
app.command('/set-style-image', async ({ ack, respond, command }) => {
  await ack();
  const [styleName, field, url] = command.text.trim().split(/\s+/);
  if (!styleName || !field || !url) return respond('Usage: /set-style-image <style> <field> <url>');
  const styles = loadStyles();
  if (!styles[styleName]) return respond(`Unknown style "${styleName}". Available: ${Object.keys(styles).join(', ')}`);
  styles[styleName][field] = url;
  saveStyles(styles);
  await respond(`Updated *${styleName}*'s *${field}* to: ${url}`);
});

// /set-image-prompt sporty <text>
app.command('/set-image-prompt', async ({ ack, respond, command }) => {
  await ack();
  const firstSpace = command.text.trim().indexOf(' ');
  const styleName = command.text.trim().slice(0, firstSpace);
  const text = command.text.trim().slice(firstSpace + 1);

  if (!styleName || !text) {
    return respond('Usage: /set-image-prompt <style> <text>  (e.g. /set-image-prompt sporty make it feel more energetic)');
  }

  const styles = loadStyles();
  if (!styles[styleName]) return respond(`Unknown style "${styleName}". Available: ${Object.keys(styles).join(', ')}`);

  styles[styleName]['image-prompt'] = text;
  saveStyles(styles);
  await respond(`Updated *${styleName}*'s image prompt.`);
});

// /set-caption-prompt sporty <text>
app.command('/set-caption-prompt', async ({ ack, respond, command }) => {
  await ack();
  const firstSpace = command.text.trim().indexOf(' ');
  const styleName = command.text.trim().slice(0, firstSpace);
  const text = command.text.trim().slice(firstSpace + 1);

  if (!styleName || !text) {
    return respond('Usage: /set-caption-prompt <style> <text>  (e.g. /set-caption-prompt sporty make it playful with more emojis)');
  }

  const styles = loadStyles();
  if (!styles[styleName]) return respond(`Unknown style "${styleName}". Available: ${Object.keys(styles).join(', ')}`);

  styles[styleName]['instagram-caption-hashtags-prompt'] = text;
  saveStyles(styles);
  await respond(`Updated *${styleName}*'s caption prompt.`);
});

// /view-style sporty — see current values for a specific style
app.command('/view-style', async ({ ack, respond, command }) => {
  await ack();
  const styleName = command.text.trim();
  const styles = loadStyles();
  const style = styles[styleName];
  if (!style) return respond(`Unknown style "${styleName}". Available: ${Object.keys(styles).join(', ')}`);
  const lines = Object.entries(style).map(([id, value]) => `*${id}*: ${value.slice(0, 80)}${value.length > 80 ? '...' : ''}`);
  await respond(`*${styleName}* settings:\n${lines.join('\n')}`);
});

// /list-styles — see what styles exist
app.command('/list-styles', async ({ ack, respond }) => {
  await ack();
  const styles = loadStyles();
  await respond(`Available styles: ${Object.keys(styles).join(', ')}`);
});

(async () => {
  await app.start(process.env.PORT || 3001);
  console.log('App running on port', process.env.PORT || 3001);
})();