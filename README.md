# inThepursuiT Podcast Bot

> Telegram bot that turns a topic into a ready-to-post podcast.
> _the dream, is to have one_

## Flow

```
You → Topic → Research → 4 Script Variants → You Pick → Audio → Telegram
```

## Setup

### 1. Clone & Install
```bash
npm install
```

### 2. Create `.env`
```bash
cp .env.example .env
```

Fill in:
- `TELEGRAM_BOT_TOKEN` — get from @BotFather on Telegram
- `ANTHROPIC_API_KEY` — your Claude API key
- `ELEVENLABS_API_KEY` — your ElevenLabs API key
- `ELEVENLABS_VOICE_ID` — voice ID from ElevenLabs dashboard

### 3. Create output directory
```bash
mkdir output
```

### 4. Run locally
```bash
node index.js
```

### 5. Deploy to Railway
- Push to GitHub
- Connect repo to Railway
- Add all env variables in Railway dashboard
- Deploy

## The 4 Script Variants

| # | Name | Style |
|---|------|-------|
| 1 | 🎓 The Deep Dive | Educational, structured, authoritative |
| 2 | 🔥 The Opinion Piece | Strong POV, takes a stance |
| 3 | 📖 The Story Arc | Narrative-led, opens with a hook |
| 4 | ⚡ The Hot Take | Punchy, fast, contrarian |

## Phase 2 (Coming)
- Automated video assembly (branded frame + waveform visualizer)
- YouTube-ready .mp4 output
- Supabase session persistence
