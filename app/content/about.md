# About Bunge Hub

## What is Bunge Hub?

Bunge Hub makes it easy to see what happens in Kenya's Parliament. It takes the official record of every sitting, the Hansard, and turns it into pages you can search and browse. It is free, open source, and built by [Mwananchi Tech](https://mwananchi.tech).

With Bunge Hub you can:

- **Look up your MP or Senator** and read what they said, which bills they moved, and how often they speak.
- **Find who represents your county** on the map.
- **Follow a bill** and see where it stands: still being debated, passed, signed into law, or dropped.
- **Send your views on a bill** to Parliament while a committee is still taking them.
- **Watch a sitting** when Parliament has a recording, and jump straight to the part you care about.
- **See what the news said** about a bill or a matter raised in the House, next to what was said in the chamber.
- **Search everything** (members, bills and topics) from one box, including what their AI summaries say. Press Ctrl+K, or ⌘K on a Mac.

It covers the **13th Parliament** (September 2022 to today), in both the National Assembly and the Senate.

## How to follow Kenya's Parliament

There are several ways, and they work well together:

- **Watch it live.** Parliament streams sittings of the National Assembly and the Senate on its [YouTube channel](https://www.youtube.com/@ParliamentofKenyaChannel).
- **Read the official record.** The [Parliament of Kenya website](https://www.parliament.go.ke) publishes the Hansard (the word-for-word record of each sitting), the bills, and committee reports.
- **Look up a member, bill or debate.** Bunge Hub turns the Hansard into a page for every MP, Senator, bill and topic, with what was said and when. [Bunge Graph](https://bunge-graph.mwananchi.tech), also by Mwananchi Tech, shows the same Parliament as a graph of members and what they spoke on.
- **Read analysis.** [Mzalendo](https://mzalendo.com) publishes yearly scorecards of MPs and Senators, and tracks bills.
- **Have your say.** Committees invite written views (memoranda) on a bill after its First Reading, with a deadline. You can email the Clerk of the House, or comment clause by clause on [CivicAI](https://civicai.parliament.go.ke), the National Assembly's own platform. Bunge Hub's bill pages show how to send your views while a bill can still take them.

## Where does the information come from?

- **Transcripts** come from the official Hansard that the [Parliament of Kenya](https://www.parliament.go.ke) publishes as PDFs for each sitting. For a sitting we do not have Parliament's copy of yet, we use the copy [Mzalendo](https://mzalendo.com) shares. Mzalendo is run by the Mzalendo Trust, a Kenyan non-profit.
- **Member profiles, committees and bill progress** come from Mzalendo.
- **Bill documents** link to the bill's own file on the Parliament of Kenya website.
- **Videos** are Parliament's own recordings on YouTube, mostly from the links on Parliament's Hansard pages. We check that each video is of the same sitting before showing it.
- **When a member stops serving**, the profile links to the official notice.
- **News stories** come from the public RSS feeds of Kenyan outlets: Nation, The Standard, Citizen Digital, Capital FM, KBC, People Daily, Kenyans.co.ke and Tuko. We keep the headline, outlet, date and link, and send you to the publisher to read the story.

## How does it work?

A program called [msingi](https://github.com/mwananchi-tech/msingi), also built by Mwananchi Tech, checks Parliament's and Mzalendo's lists of sittings regularly. For each new sitting it reads the transcript, notes who spoke and about what, and files it under the right member, bill and topic.

New information can take up to a day to show on every page.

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
- **A sitting shows up once its Hansard is published**, by Parliament or by Mzalendo. Parliament usually publishes a few days after the sitting, so the newest sittings can take a little while to appear.

Spotted a mistake? [Tell us on GitHub](https://github.com/mwananchi-tech/bunge-hub/issues/new/choose), or email [hello@c12i.xyz](mailto:hello@c12i.xyz).

If the Hansard names you and you want something here corrected or removed, email [hello@c12i.xyz](mailto:hello@c12i.xyz) with a link to the page. You don't need a GitHub account, and the request stays private.

## Open source

Bunge Hub is free and open source under the [AGPL-3.0 licence](https://github.com/mwananchi-tech/bunge-hub/blob/main/LICENSE). Anyone can use the code, suggest changes, or report problems. If you run a changed version as a website, the licence asks you to publish your changes too.
