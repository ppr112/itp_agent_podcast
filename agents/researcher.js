require('dotenv').config();
const Anthropic = require('@anthropic-ai/sdk');

const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

async function researchTopic(topic) {
  const response = await client.messages.create({
    model: 'claude-sonnet-4-6',
    max_tokens: 2000,
    system: `You are a research assistant for a podcast called "inThepursuiT" — a personal brand built on the philosophy that having a dream is itself the foundational act.

Your job is to gather rich, accurate context on topics so a podcast host can speak about them with depth and conviction.

Return your research as a structured summary covering:
- Core facts and current state
- Key tensions, debates, or interesting angles
- Surprising or counter-intuitive insights
- Real examples, stories, or data points
- Why this topic matters right now

Be thorough. The host will use this to craft a compelling solo podcast.`,
    messages: [{ role: 'user', content: `Research this topic thoroughly: "${topic}"` }]
  });

  const textBlocks = response.content.filter(b => b.type === 'text');
  return textBlocks.map(b => b.text).join('\n');
}

module.exports = { researchTopic };
