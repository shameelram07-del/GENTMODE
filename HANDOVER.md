# GENTMODE handover for Claude Cowork

Your job is to use ChatGPT to turn photos of the owner into a drawn character sheet. Claude Code will then model that character in 3D and put it in the app in place of the mannequin. You do not need to change any code.

- **Live app:** https://shameelram07-del.github.io/GENTMODE/ (the capitals matter)
- **Code:** https://github.com/shameelram07-del/GENTMODE

## What the owner wants

GENTMODE plans daily outfits for the office, the gym and time off, using the weather and the owner’s own wardrobe. A 3D figure wears each outfit. The owner wants that figure to be them, moving like a real person: shifting their weight, moving their hands and legs, scratching their head.

The movement is already built and runs on the mannequin. The likeness is missing, and that is what you are producing.

## Why a drawing and not a video

The figure has to change between 44 pieces of clothing and turn when it is dragged. A ChatGPT picture or video is flat, so its clothes cannot be swapped. Use ChatGPT for the design only. The app’s own 3D figure does the moving.

## Before you start

Ask the owner for these:

1. Photos of their face from the front, the left side and the right side, in even light with no hat or sunglasses.
2. One full-length photo, standing straight, for build and proportions.
3. Their height, and anything to keep or leave out, such as glasses, a beard or a watch.
4. A yes to uploading those photos to ChatGPT.

Let the owner sign in to ChatGPT themselves. Do not ask for their password.

**The GitHub repository and the website are public.** Never put the photos in either. The finished character will be public once it is in the app, so get the owner’s approval of the final sheet first.

## Step 1: make the face sheet

Upload the photos to ChatGPT and send this:

> Using these photos of me, design a stylised 3D character that is clearly recognisable as me. Simplified, elegant shapes, like a high-end animated film. Not photorealistic. Keep my face shape, hairline, hairstyle, eyebrows, nose, facial hair and skin tone accurate. Neutral expression, mouth closed, eyes open.
>
> Draw a head turnaround on a plain light grey background: front, left side, right side and back, in one row, all at the same scale with the eyes on the same horizontal line. Even studio light, no strong shadows, no text.

Compare the result with the photos. Check the hairline, nose and jaw first, because they carry most of the likeness. Ask ChatGPT to correct one thing at a time.

## Step 2: make the body sheet

In the same chat, so the character stays the same, send this:

> Now draw the same character full length: front, left side and back, in one row at the same scale with the feet on the same line. Standing straight, arms slightly away from the body, hands open and relaxed, feet hip-width apart. Plain fitted grey T-shirt and shorts, bare feet. Keep my real build and proportions. Plain light grey background, even light, no text.

Clothes should be plain and close-fitting. The app adds the real ones.

## Step 3: check and hand back

Show the owner both sheets and get a clear yes. Then give them these files to upload to the Claude Code session:

| File | What it is |
|---|---|
| `face-sheet.png` | Four head views, largest size ChatGPT offers |
| `body-sheet.png` | Three full-length views, largest size ChatGPT offers |
| `notes.txt` | Height, colours for skin, hair and eyes as hex codes, and anything to keep or leave out |

The sheets are ready when:

- the owner recognises themselves
- every view shows the same person, with the same hair and features
- the heads line up at eye level and the bodies line up at the feet
- nothing is cropped and there is no text on the image

## If something goes wrong

- **ChatGPT refuses a photo:** ask for the character from a written description of the owner’s features, then correct it against the photos yourself.
- **The views do not match each other:** ask for the front view alone, get that right, then request each other view separately using it as the reference.
- **You cannot reach ChatGPT:** give the owner the two prompts above to paste in themselves. The result is the same.

## Where the app is up to

| Part | State |
|---|---|
| Outfit planning, seven-day view | Working |
| Live weather by city | Working |
| Install to phone, open offline | Working |
| Movement: breathing, weight shifts and eight gestures | Working |
| The owner’s likeness | Live. Modelled in `js/person.js` from the body sheet |
| Shoes and gym clothes | Stand-ins, to be replaced with the owner’s own |
| Adding or editing clothes in the app | Not built |
| Scanning the wardrobe from video | Scanner drafted, not in the live app. It needs a server and a paid AI key |

## For whoever works on the code

- `index.html`, `css/` and `js/` at the top level are the live app. GitHub Pages publishes the default branch, `claude/gifted-feynman-jh2tw1`, so every push goes live.
- `js/figure.js` sculpts the body and clothes. The head is in `body()`, and that is what the character replaces.
- `js/motion.js` holds the skeleton and the gestures. A new head needs to follow the `head` bone, which pivots at the base of the skull.
- `js/stage.js` draws the scene, `js/engine.js` picks outfits and `js/wardrobe.js` lists the clothes.
- `public/`, `server.js` and `scan.js` are the earlier version with the wardrobe scanner. They are not part of the live app.
- Run `npm install`, then `npm test`.
