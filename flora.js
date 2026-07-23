const fs = require('fs');
const path = require('path');

const FLORA_BASE = 'https://app.flora.ai/api/v1';

const IMAGE_FIELDS = [
  'reference-1', 'reference-2', 'reference-3', 'reference-4', 'reference-5', 'reference-6',
  'watch-product-reference', 'watch-product-reference-2', 'watch-product-reference-3',
  'watch-product-reference-4', 'watch-product-reference-5', 'watch-product-reference-6',
];
const TEXT_FIELDS = ['image-prompt', 'instagram-caption-hashtags-prompt'];

function loadStyles() {
  return JSON.parse(fs.readFileSync(path.join(__dirname, 'styles.json'), 'utf-8'));
}

function saveStyles(styles) {
  fs.writeFileSync(path.join(__dirname, 'styles.json'), JSON.stringify(styles, null, 2));
}

async function createFloraJob(styleName) {
  const styles = loadStyles();
  const style = styles[styleName];
  if (!style) throw new Error(`Unknown style "${styleName}". Available: ${Object.keys(styles).join(', ')}`);

  const inputs = [
    ...IMAGE_FIELDS.map((id) => ({ id, type: 'imageUrl', value: style[id] })),
    ...TEXT_FIELDS.map((id) => ({ id, type: 'text', value: style[id] })),
  ];

  console.log('Inputs being sent:', JSON.stringify(inputs, null, 2)); // ADD THIS LINE

  const res = await fetch(`${FLORA_BASE}/techniques/${process.env.FLORA_TECHNIQUE_SLUG}/runs`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${process.env.FLORA_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ inputs, mode: 'async' }),
  });

  const data = await res.json();
  console.log('Flora job creation response:', data);
  if (data.error) {
    throw new Error(`Flora rejected the request: ${data.error.message}`);
  }
  return data;
}

async function pollFloraJob(pollUrl, intervalMs = 3000, maxAttempts = 60) {
  for (let i = 0; i < maxAttempts; i++) {
    const res = await fetch(pollUrl, {
      headers: { Authorization: `Bearer ${process.env.FLORA_API_KEY}` },
    });
    const data = await res.json();
    console.log(`Poll attempt ${i + 1}:`, data);
    if (data.status === 'completed') {
      const imageOutput = data.outputs.find((o) => o.output_id === 'image');
      const textOutput = data.outputs.find((o) => o.output_id === 'instagram-caption-hashtags');
      return {
        imageUrl: imageOutput.url,
        caption: textOutput.url, // Flora puts the caption text in the "url" field even though it's type "text"
      };
    }
    if (data.status === 'failed') throw new Error('Flora job failed');
    await new Promise((r) => setTimeout(r, intervalMs));
  }
  throw new Error('Flora job timed out');
}

module.exports = { createFloraJob, pollFloraJob, loadStyles, saveStyles };