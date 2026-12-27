import Anthropic from '@anthropic-ai/sdk';
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod';
import { z } from 'zod';
import { TYPES, MODES } from './public/engine.js';

export const MODEL = process.env.GENTMODE_MODEL || 'claude-opus-5-6';
export const PATTERNS = ['plain', 'striped', 'checked', 'printed', 'textured'];

const Wardrobe = z.object({
  items: z.array(z.object({
    name: z.string().describe('Short name the owner would recognise, e.g. "Sage linen shirt"'),
    type: z.enum(Object.keys(TYPES)),
    color: z.string().describe('Main fabric colour as #rrggbb, corrected for shadow and colour cast'),
    pattern: z.enum(PATTERNS),
    warmth: z.number().describe('Whole number, 0 (shorts) to 5 (winter coat)'),
    waterproof: z.boolean().describe('True only when it is clearly a rain shell or similar'),
    modes: z.array(z.enum(MODES)),
    sure: z.boolean().describe('False if type or colour is a guess, e.g. only a sleeve edge is visible'),
    image: z.number().describe('Number of the image that shows it best'),
    box: z.object({ x1: z.number(), y1: z.number(), x2: z.number(), y2: z.number() })
      .describe('Visible part of the garment, in absolute pixels of that image'),
  })),
});

const PROMPT = `These images show one person's wardrobe. They may be frames from a single slow video, so the same garment can appear in several images.

List every distinct garment, pair of shoes and accessory you can identify.
- List each physical item once, using the image where it is clearest. Two similar garments hanging side by side are two items.
- Clothes on a rail usually show only a sleeve or shoulder. Work out the type from fabric, cuffs, collar and length, and set sure to false when it is a guess.
- Include folded stacks when you can tell separate items apart.
- Skip hangers, storage boxes, toys, bags of linen, furniture and anything reflected in a mirror. Skip slivers too narrow to tell what they are.
- modes says where the owner could wear it: office (smart or business casual), gym (training), casual.
- Give box coordinates as absolute pixels in the image you name, tight around the visible fabric.`;

export class ScanError extends Error {}

export function cleanItems(items, imageCount) {
  return items
    .filter((i) => /^#[0-9a-f]{6}$/i.test(i.color) && TYPES[i.type])
    .map((i) => ({
      ...i,
      name: i.name.slice(0, 60),
      color: i.color.toLowerCase(),
      warmth: Math.min(5, Math.max(0, Math.round(i.warmth))),
      modes: i.modes.length ? [...new Set(i.modes)] : [...TYPES[i.type][2]],
      image: Math.min(imageCount, Math.max(1, Math.round(i.image))) - 1, // back to a zero-based index
    }));
}

/** images: [{ data: base64 JPEG, width, height }] already sized so the API will not resize them. */
export async function scanWardrobe(images, client = new Anthropic()) {
  const content = images.flatMap((img, n) => [
    { type: 'text', text: `Image ${n + 1} (${img.width}x${img.height} pixels)` },
    { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: img.data } },
  ]);
  let message;
  try {
    message = await client.beta.messages.stream({
      model: MODEL,
      max_tokens: 64000,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      output_config: { effort: 'medium', format: betaZodOutputFormat(Wardrobe) },
      messages: [{ role: 'user', content: [...content, { type: 'text', text: PROMPT }] }],
    }).finalMessage();
  } catch (e) {
    console.error('Scan failed:', e.message);
    if (e instanceof Anthropic.AuthenticationError) throw new ScanError('The Claude API rejected the server’s key. Check ANTHROPIC_API_KEY.');
    if (e instanceof Anthropic.RateLimitError) throw new ScanError('The Claude API is busy. Wait a minute, then scan again.');
    if (e instanceof Anthropic.BadRequestError) throw new ScanError('The Claude API refused the request. The server log has the details.');
    if (e instanceof Anthropic.APIConnectionError) throw new ScanError('The server couldn’t reach the Claude API. Check its connection.');
    throw new ScanError('The scan didn’t finish. Try again, or add pieces by hand.');
  }
  if (message.stop_reason !== 'end_turn' || !message.parsed_output) {
    console.error('Scan gave no usable output:', message.stop_reason);
    throw new ScanError('The scan didn’t return a usable list. Try again with a slower, brighter video.');
  }
  return cleanItems(message.parsed_output.items, images.length);
}
