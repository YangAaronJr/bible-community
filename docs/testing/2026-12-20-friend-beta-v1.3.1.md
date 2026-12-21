# Selah — Friend Beta Tester Kit (v1.3.1)

*Date: 2026-12-20*

A lightweight, semi-professional testing kit for running a **3-person beta test** (you + 2 friends) on the **production URL**.

It is designed to be **modular**:
- **Stage 1 (~25–35 min)** gives you full functional & bug coverage (`#97`).
- **Stage 2 (Optional, 3–5 days)** gives you real product truth (`#108`, `#214`, `#215`) if your friends are up for actually using the Circle together for a few days.

---

## Part 1: Facilitator Pre-Flight (For You — 5 Min Before Sending)

Do these quick prep steps on your production URL before sending the invite:

1. **Create a dedicated test Circle** (e.g., `"Test Circle"` or `"Philippians Beta"`).
   - Set a short shared reading plan like **Philippians (4 chapters)** or **1 John (5 chapters)** (1 chapter/day).
   - Schedule a **Next Gathering** a few days out so the Next Gathering card is live on Circle Home.
   - Create one starter **Circle Doc** (e.g., `"Week 1 Study Notes"`) with 2–3 lines of text so you can test concurrent editing.
2. **Copy two codes to paste into your invite message:**
   - Your **6-character Circle Invite Code**
   - Your **Friend Code**
3. **Pick one feedback channel** outside the app (iMessage, WhatsApp, Discord, etc.) so they can drop screenshots easily if something breaks inside Selah.
4. **Golden Rule of Usability Testing:**
   - **Don't explain how to use the app beforehand.** If a friend asks *"Wait, where do I find X?"*, resist fixing it immediately—ask *"Where did you expect it to be?"* first, jot it down, and *then* help them.

> **Note:** Because this runs on **Production**, remind them their real accounts will stay intact, and you can archive or leave the test Circle once testing wraps up.

---

## Part 2: Shareable Tester Brief (Copy & Send to Your Friends)

> **Hey! Thanks for helping me test Selah (Bible Community).**
>
> **What it is:** A quiet, private Bible reading and small-group fellowship app (Circles max out at 12 people, no streaks/guilt, supports paper Bibles too).
>
> **What I need from you:**
> 1. **Be brutally honest.** You won't hurt my feelings—if something feels confusing, clunky, slow, or unnecessary, that's the exact gold I'm looking for.
> 2. **Don't worry about "doing it right."** If you get lost looking for a button, *that's a bug in my design, not you.* Tell me where you expected it to be!
> 3. **Use your phone** (iPhone Safari or Android Chrome).
>
> **Link:** `<YOUR_PRODUCTION_URL>`
> **Circle Invite Code:** `<6-CHAR-CODE>`
> **My Friend Code:** `<YOUR-FRIEND-CODE>`
>
> **How to report anything weird (just text me this):**
> - **Trying to do:** (e.g. "Highlight John 1:1 and save a note")
> - **What happened:** (e.g. "Button didn't respond / text cut off")
> - **Device:** (e.g. "iPhone 15, Safari, Dark Mode") + **Screenshot** if possible

---

## Part 3: Stage 1 — Guided Missions (~25–35 Minutes)

Send these 6 short missions. They can do Missions 1–3 solo, and Missions 4–6 together with you in a quick 15-minute overlap (either on a call or texting back and forth).

### Mission 1: Cold Start & Setup (~5 min)
- [ ] Open the production URL on your phone browser.
- [ ] **Install it to your Home Screen (PWA)** *(iOS Safari: Share → Add to Home Screen; Android Chrome: Menu → Install App)* and open it from the Home Screen icon.
- [ ] Create a new account and complete the **onboarding flow** without asking for help.
- [ ] *(One tester only)* Sign out once and test **"Forgot Password"** on the login screen to confirm the reset email & flow work end-to-end.

### Mission 2: Circle & Friends (~5 min)
- [ ] Join our Circle using the **6-character invite code**.
- [ ] Add me as a **Friend** using my **Friend Code** (and add the other tester too once they're in).
- [ ] Send me a quick **1-on-1 DM** and check that replies appear in real time without refreshing.

### Mission 3: Scripture Reader, Audio & Physical Bible (~7 min)
- [ ] Open today's chapter from **Home** into the **Reader**.
- [ ] Try switching **Bible translations** (e.g., BSB → NET or KJV) and try the **Audio Bible** player (play, pause, speed, then navigate to another tab like Home—confirm audio stops cleanly).
- [ ] Tap a verse (or select multiple verses): add a **highlight**, a **bookmark**, and write **2 reflections**:
  - One **Private** reflection.
  - One **Shared with our Circle** (try cross-posting to chat if offered).
- [ ] Go back to **Home** and toggle **Physical Bible** completion for a chapter, then visit **Journey** to see how your progress, notes, and saved verses look.

### Mission 4: Circle Fellowship — Chat, Threads, Prayer & Photo (~7 min)
- [ ] In our Circle **Group Chat**, send a normal message.
- [ ] **Reply to someone's message in a Thread** (and see if you can find it again later).
- [ ] Upload a **photo** (bonus: snap a photo of a handwritten note or Bible page and try the **OCR** text extraction).
- [ ] Post a **Prayer Request** on the Prayer Board, tap **"Praying"** on someone else's request, and add a **Prayer Update** to yours.

### Mission 5: Shared Doc & Next Gathering (~5 min)
- [ ] Open the shared **Circle Doc** at the *same time* as me and type a line or two simultaneously (we want to see if sync or conflict handling behaves cleanly).
- [ ] On **Circle Home**, RSVP to our **Next Gathering** (`Going` / `Maybe`) and try exporting the `.ics` calendar file.

### Mission 6: Gentle Ring, Push Notifications & Polish (~5 min)
- [ ] Enable **Push Notifications** in Settings (note whether the iOS/Android prompt and instructions make sense).
- [ ] Visit my **Member Profile** and send me a **Gentle Ring**—let's verify whether the push notification arrives on our phones and tapping it opens the right screen.
- [ ] Switch between **Light Mode** and **Dark Mode** in Settings and glance through Home, Reader, and Circle for any hard-to-read text or layout clipping.

---

## Part 4: Stage 2 — Optional "Lived-In" Mini-Circle (3–5 Days)

If your friends are up for it, don't give them any more tasks after Stage 1. Just **actually use the app together for 3–5 days** (e.g., read 1 chapter of Philippians or 1 John per day):

- Read the daily chapter (in-app or paper Bible).
- Drop 1–2 real thoughts, questions, or prayer requests during the week.
- Use whatever features feel natural—and **ignore** whatever feels forced.

**What you (as facilitator) quietly observe during these 3–5 days:**
1. **Chat vs. Threads (`#108`):** Do they naturally post in the linear chat, or do they open Topic Threads? Do cross-posted verse notes and prayer cards make the chat feel noisy or helpful?
2. **Retention & Friction:** Do they actually open the app on Day 2 and Day 3 without you reminding them?
3. **Notifications:** Do Web Push notifications reliably arrive on iOS/Android PWAs, or do they silently fail or feel spammy?
4. **Unused Features:** Which tabs/buttons do they never touch?

---

## Part 5: 10-Minute Post-Test Debrief Scorecard

Ask these **6 quick questions** after Stage 1 (or at the end of Stage 2) and log the answers straight into your GitHub issues:

| # | Question to Ask Your Friends | Maps To |
| --- | --- | --- |
| 1 | **First 5 minutes:** What was the *single most confusing* moment or screen? | Onboarding / UX polish |
| 2 | **Vibe check:** Did the app feel *calm and grace-centered*, or did anything feel like pressure/clutter? | Core Selah ethos |
| 3 | **Group Chat vs. Threads:** Did threads make sense, or did chat feel cluttered with reflections/prayers? Would a separate *"Honest Questions"* box feel better? | **`#108`** (Chat architecture) |
| 4 | **Handwritten Notes / OCR:** Did uploading/scanning a notebook photo feel useful in Chat, or would it belong better in **Circle Docs**? | **`#214`** (OCR placement) |
| 5 | **Next Gathering & Weekly Rhythm:** What would make **Circle Home** feel like a place you want to check mid-week (e.g., a pinned Verse of the Week, linked study doc, or weekly check-in)? | **`#212`**, **`#215`** |
| 6 | **Keep / Cut / Fix:** What's **1 thing you loved**, **1 thing you'd never use**, and **1 bug or annoyance** that stood out most? | `v1.4.0` / `v1.5.0` triage |

---

## Bug Triage Cheatsheet (For You After Testing)

As reports come in, bucket them into 3 tiers so you don't get overwhelmed:
- **P0 — Blocker (Fix immediately):** Can't sign up/log in, crashes/white screens, data lost, privacy/RLS leak, push/auth completely broken.
- **P1 — Friction (Fix before inviting more people):** Confusing labels, mobile layout clipping, slow/flaky sync, dark mode contrast bugs.
- **P2 — Product / Feature Idea (Log in GitHub Issues):** Feature requests, architectural decisions (`#108`, `#214`), and nice-to-haves for `v1.4.0+`.
