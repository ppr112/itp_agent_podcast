const Anthropic = require('@anthropic-ai/sdk');

const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

const VARIANTS = [
  {
    id: 1,
    name: '🎓 The Deep Dive',
    description: 'Educational, structured, builds understanding layer by layer',
    instruction: `Write as a knowledgeable guide who breaks down complexity with clarity. 
Start by framing why this topic matters. Build the argument progressively — each point 
leading naturally to the next. Use analogies and real examples. End with a insight that 
reframes how the listener sees the topic. Tone: calm, authoritative, confident.`
  },
  {
    id: 2,
    name: '🔥 The Opinion Piece',
    description: 'Strong POV, takes a clear stance, makes the listener think',
    instruction: `Write as someone who has thought deeply about this and has a clear, 
possibly unpopular opinion. Open with your thesis — don't bury it. Challenge conventional 
thinking. Use evidence to back the POV but don't be afraid to be provocative. 
End with a challenge to the listener. Tone: direct, confident, slightly edgy.`
  },
  {
    id: 3,
    name: '📖 The Story Arc',
    description: 'Narrative-led, opens with a hook, weaves facts into a story',
    instruction: `Write as a storyteller. Open with a specific scene, person, or moment 
that pulls the listener in — not with the topic itself. Let the story carry the information. 
Build tension and release. The facts and insights emerge from the narrative, not the other 
way around. End with a resonant moment that connects back to the opening. Tone: warm, 
immersive, human.`
  },
  {
    id: 4,
    name: '⚡ The Hot Take',
    description: 'Punchy, fast, contrarian — built for attention and shareability',
    instruction: `Write as someone who has 60 seconds to change how you think about something. 
Every sentence earns its place. Open with a statement that stops the listener. Move fast. 
Use short punchy paragraphs. Don't explain everything — leave some things for the listener 
to connect. End with something they'll want to repeat to someone else. Tone: urgent, sharp, fearless.`
  }
];

async function generateScripts(topic, research, targetLength = 'medium') {
  const wordTargets = { short: 450, medium: 1000, long: 1500 };
  const wordCount = wordTargets[targetLength] || 1000;

  const scriptPromises = VARIANTS.map(variant =>
    client.messages.create({
      model: 'claude-sonnet-4-6',
      max_tokens: 2000,
      system: `You are the voice of "inThepursuiT" — a podcast built on the philosophy that 
having a dream is itself the foundational act. The host is shaped by Kobe Bryant's philosophy 
of mastery and conviction, comes from rural India, and thinks deeply about systems, people, 
and what it takes to build something real.

The podcast speaks to builders, dreamers, and people who refuse to accept the default path.

CRITICAL RULES:
- Write ONLY the spoken script — no stage directions, no [pause], no formatting markers
- Write exactly as it will be spoken aloud by a single host
- No intro music cues, no "welcome back" filler — start with impact
- Target approximately ${wordCount} words
- Do not mention the podcast name in the script itself`,
      messages: [{
        role: 'user',
        content: `Topic: "${topic}"

Research & Context:
${research}

Script Style: ${variant.name}
${variant.instruction}

Write the complete podcast script now.`
      }]
    }).then(response => ({
      id: variant.id,
      name: variant.name,
      description: variant.description,
      script: response.content
        .filter(b => b.type === 'text')
        .map(b => b.text)
        .join('\n')
    }))
  );

  return Promise.all(scriptPromises);
}

module.exports = { generateScripts, VARIANTS };
