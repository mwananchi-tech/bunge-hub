# About Bunge Hub

## What is Bunge Hub?

Bunge Hub makes it easy to see what happens in Kenya's Parliament. It takes the official record of every sitting, the Hansard, and turns it into pages you can search and browse.

With Bunge Hub you can:

- **Look up your MP or Senator** and read what they said, which bills they sponsored, and how often they speak.
- **Find who represents your county** on the map.
- **Follow a bill** and see where it stands: still being debated, passed, signed into law, or dropped.
- **Watch a sitting** when Parliament has a recording, and jump straight to the part you care about.
- **See what the news said** about a bill or a matter raised in the House, next to what was said in the chamber.
- **Search everything** (members, bills and topics) from one box. Press Ctrl+K, or ⌘K on a Mac.

It covers the **13th Parliament** (September 2022 to today), in both the National Assembly and the Senate.

## Where does the information come from?

- **Transcripts, member profiles and bill progress** come from [Mzalendo](https://mzalendo.com), run by the Mzalendo Trust, a Kenyan non-profit that collects the official Hansard published by Parliament.
- **Bill documents** link to the bill's own file on the Parliament of Kenya website.
- **Videos** are Parliament's own recordings on YouTube.
- **When a member stops serving**, the profile links to the official notice.
- **News stories** come from the public RSS feeds of Kenyan outlets: Nation, The Standard, Citizen Digital, Capital FM, KBC, People Daily, Kenyans.co.ke and Tuko. We keep the headline, outlet, date and link, and send you to the publisher to read the story.

Thank you to the [Mzalendo Trust](https://mzalendo.com) and the **Parliament of Kenya** for making this record public.

## How does it work?

A program called [msingi](https://github.com/mwananchi-tech/msingi), also built by Mwananchi Tech, checks for new sittings regularly. For each one it reads the transcript, notes who spoke and about what, and files it under the right member, bill and topic.

New information can take a couple of hours to show on every page.

Curious about the details? Read [how the pipeline works](https://collinsmuriuki.xyz/how-the-odnelazm-ingest-pipeline-works/).

## AI summaries

Some pages have a short summary written by an AI model, labelled with the model that wrote it. Treat it as a quick guide: it can miss nuance or get things wrong. The full transcript is always there to check.

An AI model also picks which news stories appear on a bill or topic. It reads each candidate headline against what was said in Parliament and keeps only stories about that bill or matter, so most are on point, but one can occasionally be off topic.

## Good to know

Keep these in mind when reading Bunge Hub:

- **Treat everything here as raw data from the Hansard.** [msingi](https://github.com/mwananchi-tech/msingi), a program, structures each transcript directly from the Hansard into members, bills and topics. No person reviews it before it appears here. Bunge Hub makes no claim that what you read is factual: it shows what was said in Parliament, not whether it is true, and it is not Parliament's official record.
- **Names are not always consistent.** A member's name may be spelled differently between sittings, or recorded only by role, like "Hon. Chairperson". Those cannot always be linked to the right profile.
- **Some bill debates may be missed or mislabelled.** Bills are picked out of the transcript headings, which name the day's agenda item rather than the bill, like "Committee Of The Whole House The Finance Bill". msingi regularly tidies these names: it strips the procedural wording, uses the official title from Mzalendo's bills tracker when the bill numbers match, and merges entries that turn out to be the same bill. This is done by fixed rules, not by AI or a person, and a bill the tracker does not list keeps the cleaned-up name from the transcript.
- **A bill's status comes from Mzalendo's bills tracker.** If the tracker has no record of a bill, we show no status rather than guess.
- **News coverage starts from December 2026**, when we began collecting stories, and only covers the outlets listed above. A bill or topic with no stories shown may still have been in the news.
- **If a sitting is not on Mzalendo yet, it is not here yet.**

Spotted a mistake? [Tell us on GitHub](https://github.com/mwananchi-tech/bunge-hub/issues/new/choose).

## Open source

Bunge Hub is free and open source under the [GPL-3.0 licence](https://github.com/mwananchi-tech/bunge-hub/blob/main/LICENSE). Anyone can use the code, suggest changes, or report problems.
