require('dotenv').config();

const { Telegraf } = require('telegraf');
const Anthropic = require('@anthropic-ai/sdk');
const path = require('path');
const fs = require('fs');

const { researchTopic } = require('./agents/researcher');
const { generateScripts } = require('./agents/scriptWriter');
const { generateAudio } = require('./agents/tts');
const { getSession, setSession, clearSession } = require('./utils/session');

const bot = new Telegraf(process.env.TELEGRAM_BOT_TOKEN);
const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

// ─── /start ───────────────────────────────────────────────────────────────────
bot.start((ctx) => {
  ctx.reply(
`🎙 *inThepursuiT Podcast Studio*
_the dream, is to have one_

Send me a topic or a short description of what you want the podcast to be about.

I'll research it, generate 4 different scripts, and once you pick one — produce your audio.`,
    { parse_mode: 'Markdown' }
  );
});

// ─── Main message handler ─────────────────────────────────────────────────────
bot.on('text', async (ctx) => {
  const userId = ctx.from.id;
  const session = getSession(userId);
  const text = ctx.message.text.trim();

  // Cancel anytime
  if (text.toLowerCase() === 'cancel' || text === '/cancel') {
    clearSession(userId);
    ctx.reply('Session cleared. Send me a new topic whenever you\'re ready.');
    return;
  }

  if (session.state === 'idle') {
    await handleTopicInput(ctx, userId, text);
    return;
  }

  if (session.state === 'awaiting_selection') {
    await handleScriptSelection(ctx, userId, text);
    return;
  }

  if (session.state === 'processing') {
    ctx.reply('⏳ Still working on it — hang tight.');
    return;
  }
});

// ─── Handle topic input ───────────────────────────────────────────────────────
async function handleTopicInput(ctx, userId, topic) {
  setSession(userId, { state: 'processing', topic });

  const researchMsg = await ctx.reply('🔍 Researching your topic...');

  try {
    const research = await researchTopic(topic);

    await ctx.telegram.editMessageText(ctx.chat.id, researchMsg.message_id, null, '✍️ Writing 4 script variants...');

    const scripts = await generateScripts(topic, research);

    setSession(userId, { state: 'awaiting_selection', scripts, research });

    await ctx.telegram.editMessageText(ctx.chat.id, researchMsg.message_id, null, '✅ Done! Here are your 4 scripts:');

    for (const script of scripts) {
      const preview = script.script.substring(0, 300).trim() + '...';
      await ctx.reply(
`*${script.id}. ${script.name}*
_${script.description}_

${preview}`,
        { parse_mode: 'Markdown' }
      );
    }

    await ctx.reply(
      '👆 Reply with *1, 2, 3, or 4* to choose your script. Pick two to merge them e.g. *1 3*\n\nOr type *cancel* to start over.',
      { parse_mode: 'Markdown' }
    );

  } catch (err) {
    console.error('Error in handleTopicInput:', err);
    clearSession(userId);
    ctx.reply('Something went wrong during research. Please try again.');
  }
}

// ─── Handle script selection ──────────────────────────────────────────────────
async function handleScriptSelection(ctx, userId, text) {
  const session = getSession(userId);

  const matches = [...text.matchAll(/[1-4]/g)].map(m => parseInt(m[0]));
  const choices = [...new Set(matches)];

  if (choices.length === 0) {
    ctx.reply('Please reply with *1, 2, 3, or 4*. You can pick two to merge them e.g. *1 3*', { parse_mode: 'Markdown' });
    return;
  }

  if (choices.length > 2) {
    ctx.reply('Pick max 2 scripts. Reply with one number or two e.g. *2* or *1 3*', { parse_mode: 'Markdown' });
    return;
  }

  // ── Two scripts — merge ───────────────────────────────────────────────────
  if (choices.length === 2) {
    const [s1, s2] = choices.map(c => session.scripts.find(s => s.id === c));
    setSession(userId, { state: 'processing' });

    const mergeMsg = await ctx.reply(`🔀 Merging *${s1.name}* + *${s2.name}*...`, { parse_mode: 'Markdown' });

    try {
      const mergeResponse = await client.messages.create({
        model: 'claude-opus-4-5',
        max_tokens: 2000,
        system: `You are the voice of "inThepursuiT" — a podcast built on the philosophy that having a dream is itself the foundational act. The host is shaped by Kobe Bryant's philosophy of mastery and conviction, comes from rural India, and thinks deeply about systems, people, and what it takes to build something real.

CRITICAL RULES:
- Write ONLY the spoken script — no stage directions, no formatting markers
- Write exactly as it will be spoken aloud by a single host
- Do not mention the podcast name in the script itself`,
        messages: [{
          role: 'user',
          content: `Two podcast scripts on the same topic both resonated. Merge them into one superior script — take the best structure, the sharpest moments, the strongest voice from each. Don't average them out. Make something better than either alone.

SCRIPT A — ${s1.name}:
${s1.script}

SCRIPT B — ${s2.name}:
${s2.script}

Write the merged script now.`
        }]
      });

      const mergedScript = mergeResponse.content
        .filter(b => b.type === 'text')
        .map(b => b.text)
        .join('\n');

      await ctx.telegram.editMessageText(ctx.chat.id, mergeMsg.message_id, null, '🎙 Generating audio from merged script...');

      await produceAudio(ctx, userId, session, mergedScript, `Merged: ${s1.name} + ${s2.name}`);

    } catch (err) {
      console.error('Error merging scripts:', err);
      clearSession(userId);
      ctx.reply('Something went wrong during merging. Please try again.');
    }
    return;
  }

  // ── Single script ─────────────────────────────────────────────────────────
  const selected = session.scripts.find(s => s.id === choices[0]);
  setSession(userId, { state: 'processing' });

  await ctx.reply(`🎙 Generating audio for *${selected.name}*...`, { parse_mode: 'Markdown' });

  await produceAudio(ctx, userId, session, selected.script, selected.name);
}

// ─── Shared audio production + delivery ──────────────────────────────────────
async function produceAudio(ctx, userId, session, script, label) {
  try {
    const outputDir = path.join(__dirname, 'output');
    if (!fs.existsSync(outputDir)) fs.mkdirSync(outputDir, { recursive: true });

    const filename = `podcast_${userId}_${Date.now()}.mp3`;
    const outputPath = path.join(outputDir, filename);

    const finalScript = script + '\n\n' + 'inThepursuiT. The dream, is to have one.';

    await generateAudio(finalScript, outputPath);

    await ctx.replyWithAudio(
      { source: outputPath },
      {
        title: `inThepursuiT — ${session.topic}`,
        performer: 'inThepursuiT',
        caption: `🎙 *${label}*\n_${session.topic}_`,
        parse_mode: 'Markdown'
      }
    );

    fs.unlinkSync(outputPath);
    clearSession(userId);
    await ctx.reply('✅ Your podcast is ready!\n\nSend me a new topic whenever you want to create another.');

  } catch (err) {
    console.error('Error producing audio:', err);
    clearSession(userId);
    ctx.reply('Something went wrong generating the audio. Please try again.');
  }
}

// ─── Global error handler ─────────────────────────────────────────────────────
bot.catch((err, ctx) => {
  console.error('Bot error:', err.message);
});

// ─── Start bot ────────────────────────────────────────────────────────────────
bot.launch({ dropPendingUpdates: true })
  .then(() => console.log('🎙 inThepursuiT Podcast Bot is running...'))
  .catch(err => console.error('Failed to launch bot:', err));

process.once('SIGINT', () => bot.stop('SIGINT'));
process.once('SIGTERM', () => bot.stop('SIGTERM'));
