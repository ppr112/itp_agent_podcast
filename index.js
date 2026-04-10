require('dotenv').config();

const { Telegraf } = require('telegraf');
const path = require('path');
const fs = require('fs');

const { researchTopic } = require('./agents/researcher');
const { generateScripts } = require('./agents/scriptWriter');
const { generateAudio } = require('./agents/tts');
const { getSession, setSession, clearSession } = require('./utils/session');

const bot = new Telegraf(process.env.TELEGRAM_BOT_TOKEN);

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

// ─── /cancel ─────────────────────────────────────────────────────────────────
bot.command('cancel', (ctx) => {
  clearSession(ctx.from.id);
  ctx.reply('Session cleared. Send me a new topic whenever you\'re ready.');
});

// ─── Main message handler ─────────────────────────────────────────────────────
bot.on('text', async (ctx) => {
  const userId = ctx.from.id;
  const session = getSession(userId);
  const text = ctx.message.text.trim();

  // ── State: waiting for topic ──────────────────────────────────────────────
  if (session.state === 'idle') {
    await handleTopicInput(ctx, userId, text);
    return;
  }

  // ── State: waiting for script selection ──────────────────────────────────
  if (session.state === 'awaiting_selection') {
    await handleScriptSelection(ctx, userId, text);
    return;
  }

  // ── State: processing (prevent double submissions) ────────────────────────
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
    // Step 1: Research
    const research = await researchTopic(topic);

    await ctx.telegram.editMessageText(
      ctx.chat.id,
      researchMsg.message_id,
      null,
      '✍️ Writing 4 script variants...'
    );

    // Step 2: Generate 4 scripts
    const scripts = await generateScripts(topic, research);

    // Save scripts to session
    setSession(userId, {
      state: 'awaiting_selection',
      scripts,
      research
    });

    // Step 3: Present the 4 options
    await ctx.telegram.editMessageText(
      ctx.chat.id,
      researchMsg.message_id,
      null,
      '✅ Done! Here are your 4 scripts:'
    );

    for (const script of scripts) {
      // Send a preview (first 300 chars of each script)
      const preview = script.script.substring(0, 300).trim() + '...';
      await ctx.reply(
`*${script.id}. ${script.name}*
_${script.description}_

${preview}`,
        { parse_mode: 'Markdown' }
      );
    }

    await ctx.reply(
      '👆 Reply with *1, 2, 3, or 4* to choose your script.\n\nOr reply /cancel to start over.',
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
  const choice = parseInt(text);

  if (![1, 2, 3, 4].includes(choice)) {
    ctx.reply('Please reply with 1, 2, 3, or 4 to pick a script.');
    return;
  }

  const selected = session.scripts.find(s => s.id === choice);
  if (!selected) {
    ctx.reply('Invalid selection. Please pick 1, 2, 3, or 4.');
    return;
  }

  setSession(userId, { state: 'processing' });

  const audioMsg = await ctx.reply(`🎙 Generating audio for *${selected.name}*...`, {
    parse_mode: 'Markdown'
  });

  try {
    // Generate audio
    const outputDir = path.join(__dirname, 'output');
    const filename = `podcast_${userId}_${Date.now()}.mp3`;
    const outputPath = path.join(outputDir, filename);

    await generateAudio(selected.script, outputPath);

    await ctx.telegram.editMessageText(
      ctx.chat.id,
      audioMsg.message_id,
      null,
      '📤 Uploading your podcast...'
    );

    // Send the audio file
  await ctx.replyWithAudio(
  { source: outputPath },
  {
    title: `inThepursuiT — ${selected.name}`,
    performer: 'inThepursuiT',
    caption: `🎙 *${selected.name}*\n_${selected.description}_`,
    parse_mode: 'Markdown'
  }
);

    // Also send the full script as a message for reference
    await ctx.reply(
`📄 *Full Script:*\n\n${selected.script}`,
      { parse_mode: 'Markdown' }
    );

    // Cleanup audio file
    fs.unlinkSync(outputPath);

    clearSession(userId);

    await ctx.reply(
      '✅ Your podcast is ready!\n\nSend me a new topic whenever you want to create another.',
    );

  } catch (err) {
    console.error('Error generating audio:', err);
    clearSession(userId);
    ctx.reply('Something went wrong generating the audio. Please try again.');
  }
}

// ─── Global error handler (prevents unhandled errors from crashing the bot) ───
bot.catch((err, ctx) => {
  console.error('Bot error for update', ctx?.update?.update_id, err.message);
});

// ─── Start bot ────────────────────────────────────────────────────────────────
console.log('🎙 Starting inThepursuiT Podcast Bot...');
console.log('Telegram Token:', process.env.TELEGRAM_BOT_TOKEN ? '✓ Set' : '✗ Missing');

// dropPendingUpdates: skip messages queued while bot was offline
bot.launch({ dropPendingUpdates: true });
console.log('🎙 inThepursuiT Podcast Bot is running...');

// Graceful shutdown
process.once('SIGINT', () => {
  console.log('Shutting down bot...');
  bot.stop('SIGINT');
});
process.once('SIGTERM', () => {
  console.log('Shutting down bot...');
  bot.stop('SIGTERM');
});
