import {AI_MODELS, effortConfig} from '../lib/ai-models.js'
import {createMessage} from '../lib/anthropic-client.js'

const SYSTEM_PROMPT = `You analyze YouTube video transcripts to identify Bible verse references.

First, look ONLY for direct references — places where the speaker explicitly names a Bible book, chapter, and/or verse (e.g., "John 3:16", "Romans chapter 8", "in First Corinthians Paul says..."), or directly reads/quotes scripture by name.

If you find direct references, list ONLY those. Do NOT include indirect or paraphrased references.

If and ONLY if there are NO direct references at all, then look for indirect/paraphrased references where the speaker is clearly alluding to a specific Bible passage without naming it.

For each verse found, provide:
1. The Bible reference (book, chapter, verse)
2. The approximate timestamp where it's mentioned
3. A brief snippet of what the speaker said

Format your response as a clean, readable list. If no Bible verses are found at all (direct or indirect), say so.`

// Finds Bible references in a "[m:ss] text" transcript. Returns Claude's readable list as-is.
export async function findBibleVerses(timestampedTranscript: string): Promise<string> {
  const message = await createMessage('bible-verses', {
    model: AI_MODELS.sonnet,
    max_tokens: 8192,
    ...effortConfig(AI_MODELS.sonnet, 'low'),
    system: SYSTEM_PROMPT,
    messages: [{role: 'user', content: `TRANSCRIPT:\n${timestampedTranscript}`}],
  })

  const textBlock = message.content.find((b) => b.type === 'text')
  return textBlock && textBlock.type === 'text' ? textBlock.text : ''
}

const MAIN_REFERENCE_PROMPT = `You read the transcript of a short daily devotional video ("From the Shepherd to the Sheep") and name its main Scripture passage: the one the pastor reads or builds the devotional on.

Return ONLY a single JSON object (no prose, no code fence):
{"reference": "<Book chapter:verse(s), e.g. John 3:16 or Romans 8:28-30, or null if the devotional quotes no Scripture>", "songName": "<title of a hymn or song he sings or names as the devotional's song, or null>"}

Use standard English book names. Give one passage; join two with "; " only when both carry the devotional equally.
He often quotes or reads Scripture without naming the chapter and verse: identify the passage from the words (KJV wording) and return it. Return null only when the devotional quotes no Scripture at all. The transcript is machine-made, so allow for misheard words.`

export type DevotionReferenceSuggestion = {reference: string | null; songName: string | null}

/** The main Bible reference (and song, if any) of a devotional, from its "[m:ss] text" transcript. */
export async function suggestDevotionReference(timestampedTranscript: string): Promise<DevotionReferenceSuggestion> {
  const message = await createMessage('devotion-backfill-reference', {
    model: AI_MODELS.sonnet,
    max_tokens: 1024,
    ...effortConfig(AI_MODELS.sonnet, 'low'),
    system: MAIN_REFERENCE_PROMPT,
    messages: [{role: 'user', content: `TRANSCRIPT:\n${timestampedTranscript}`}],
  })

  const textBlock = message.content.find((b) => b.type === 'text')
  const raw = textBlock && textBlock.type === 'text' ? textBlock.text : ''
  const start = raw.indexOf('{')
  const end = raw.lastIndexOf('}')
  if (start === -1 || end <= start) return {reference: null, songName: null}
  try {
    const parsed = JSON.parse(raw.slice(start, end + 1)) as Record<string, unknown>
    const text = (v: unknown) => (typeof v === 'string' && v.trim() && v.trim() !== 'null' ? v.trim() : null)
    return {reference: text(parsed.reference), songName: text(parsed.songName)}
  } catch {
    return {reference: null, songName: null}
  }
}
