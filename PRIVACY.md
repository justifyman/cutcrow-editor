# Cutcrow Privacy Policy

Effective 28 November 2026

Cutcrow ("we", "us") is a desktop video editor. This policy explains what happens to your
information when you use the Cutcrow app or visit our website. It covers Cutcrow 3; if you still
use Cutcrow 2, the policy that came with it describes what Cutcrow 2 does.

**The short version:** Cutcrow runs on your computer. We don't run servers that receive your
videos, projects or chats, we don't have accounts, and the app doesn't collect analytics, telemetry
or usage data. Our website uses Google Analytics only if you agree to it. The only information that
leaves your computer because of Cutcrow is listed below. The AI agent you use (such as Claude Code
or Codex) is a separate program from another company, and what it sends is governed by that
company's policy.

## What stays on your computer

Everything you make in Cutcrow is stored locally, on your own disk:

- **Projects:** each project is a folder of its own: the composition's code, your media library,
  your timeline flags and notes, and the files an agent makes there. Your original media files are
  only read, never uploaded.
- **Chat history:** your conversations with the agent in Cutcrow's chat.
- **Media analysis:** previews, thumbnails, waveforms and speech transcripts. Transcription runs on
  your computer; your audio is never sent anywhere for it.
- **Your library and settings:** brand kits, skills, the MCP servers you add, your appearance
  settings and your recent projects.
- **Your trial and licence:** when the trial started, and, once you activate one, your licence
  key, the email address of the purchase it belongs to, and when it was last checked. The key is
  encrypted with your system's secure storage (Keychain on macOS, Credential Manager on Windows,
  GNOME Keyring or KWallet on Linux) where your computer has it.

These live in Cutcrow's data folder (on Linux `~/.config/Cutcrow`, on Windows
`%APPDATA%\Cutcrow` and `%LOCALAPPDATA%\Cutcrow`, on macOS `~/Library/Application Support/Cutcrow`),
plus your project folders (by default `Videos/Cutcrow`). The secrets of MCP servers you add are
encrypted the same way as the licence key.

You can delete all of this at any time: remove the licence in Settings → Licence, and delete the
folders above.

## What Cutcrow sends, and to whom

Cutcrow itself connects to the internet only for these things:

1. **Licence checks, with Gumroad.** When you activate a licence key, and about once a week
   afterwards, Cutcrow sends the key and our product ID to Gumroad (our payment provider) to check
   that it's valid, and that it hasn't been refunded or, for a monthly licence, cancelled and run
   out. Gumroad replies with details of the purchase, including its email address, which Cutcrow
   keeps on your computer to show which purchase the licence belongs to. The free trial needs no
   key and makes no checks. Gumroad's own privacy policy covers your purchase:
   <https://gumroad.com/privacy>.
2. **Updates.** Cutcrow checks for a newer version every few hours. On Windows and macOS it asks
   update.electronjs.org (a free service from the Electron project) and downloads the update from
   GitHub, where we publish our releases; on Linux it reads a small file from GitHub and downloads
   the update from there. Like any web request, this reveals your IP address, app version and
   operating system to those services. We don't receive it.
3. **Speech model, from Hugging Face.** The first time you transcribe or make captions, Cutcrow
   downloads the speech model from Hugging Face. Nothing about your media is sent.
4. **Fonts, from Google Fonts.** When a project uses a Google font, Cutcrow downloads it from Google
   Fonts, which reveals your IP address to Google: <https://policies.google.com/privacy>.
5. **Inspiration videos.** The videos under the prompt on Cutcrow's home page, and their previews,
   load from skillry.dev, which hosts them. Like any web request, this reveals your IP address to
   it.
6. **Skills, from GitHub.** When you import skills from a GitHub link in Settings → Skills, Cutcrow
   lists that repository's files with GitHub's API and downloads the skills. GitHub's privacy
   statement: <https://docs.github.com/site-policy/privacy-policies/github-general-privacy-statement>.
7. **Media your project links to.** A project can name a picture, video, sound or font by its web
   address (an agent often does). Cutcrow downloads it from that address to show it.
8. **Links you open,** such as help pages or the checkout, open in your web browser.

We don't sell, rent or share your information, and there are no ads or third-party trackers in
Cutcrow.

## The AI agent you use

Cutcrow doesn't contain an AI model. It works with an AI agent you install and sign into yourself:
in Cutcrow's chat, **Claude Code** (from Anthropic), **Codex** (from OpenAI), **Cursor** (from
Anysphere) or **OpenCode**; or any agent you connect to Cutcrow's tools. Nothing is connected until
you choose to connect one.

When you use an agent, it gets what it needs to edit:

- your messages, the files you attach, and what you point it at (a scene, a flag, a mark you drew);
- through Cutcrow's tools, details of your project: its code and media library, file names and
  locations, transcripts, and frames from your videos when it asks for them;
- the project's folder, where it can create and change files.

Depending on the permissions you give it, the agent can also run commands, read other files on your
computer and use the internet.

The agent sends what it works with to its own company to generate its responses, under **your**
account with them and **their** privacy policies:

- Anthropic: <https://www.anthropic.com/legal/privacy>
- OpenAI: <https://openai.com/policies/privacy-policy>
- Cursor: <https://cursor.com/privacy>

OpenCode sends it to whichever AI provider you set up in OpenCode.

**Settings → Agents.** "Install for me" runs an agent's official installer, which downloads it from
its vendor. "Sign in" opens a terminal on the agent's own sign-in, so your account details only go
to its vendor. An API key you save there is kept encrypted on your computer and given only to that
agent's sessions in Cutcrow's chat, which bill your account with its vendor. So that an agent can
use Cutcrow's tools in the chat, Cutcrow adds its own tool server (an address on your computer) to
that agent's settings: Cursor's in your home folder. OpenCode is given it for each session, without
changing its settings.

We never see your agent account, your sign-in or your API keys, and Cutcrow never sends them to us.

**MCP servers you add.** If you add your own MCP servers (Settings → MCP servers), Cutcrow starts
them, or connects to their address, for the chat's agent, with the secrets you saved for them. The
agent sends them whatever it uses them for, which can include details of your project. They are
run by you or by whoever made them, and what they do with that information is up to them and their
own policies. Cutcrow never sends us anything about them.

Cutcrow's tools for agents stay on your computer: their server only accepts connections from your
own machine.

## Our website

Our website has no accounts and no advertising trackers.

**Google Analytics, only if you agree.** When you first visit, we ask whether we may use Google
Analytics to see how people find and use the site (which pages are visited, roughly from where,
on what kind of device, and which site sent them). If you say no, or don't answer, Google's script
isn't loaded and nothing is sent. If you say yes, Google Analytics sets cookies (named `_ga…`) and
Google processes this information under its privacy policy: <https://policies.google.com/privacy>.
Advertising features are turned off. Your choice is kept in your browser; change it any time with
**Cookie settings** at the bottom of every page (saying no again deletes the cookies). We use these
statistics only to improve the site.

**News by email, only if you ask.** If you enter your email address in the sign-up form on our
website, we use it only to send you Cutcrow news and updates. It's kept by Netlify, which hosts our
website (<https://www.netlify.com/privacy/>), and by the email service we use to send those emails.
We don't sell it or share it with anyone else. Use the unsubscribe link in any email, or email us,
and we'll stop and delete your address. The sign-up is separate from the app: Cutcrow never sends
your email address to us for this.

Our website's fonts and pictures are served from our own site, so showing the page doesn't send
your IP address to anyone else.

**Trying the brand reader.** If you type a website address into "One link, a whole launch" on our
website, that address goes to our server (run by Netlify), which visits that website to read its
colours, logo, fonts and wording, and sends the result back to your browser. We don't keep the
address or the result, and the website you name sees a visit from our server, not from you. Only
type addresses of public websites.

**Buying and downloading.** Buying Cutcrow, your licence key and your receipts are handled on
Gumroad, under Gumroad's privacy policy: <https://gumroad.com/privacy>. Downloads come from GitHub,
where we publish Cutcrow's releases, under GitHub's privacy statement:
<https://docs.github.com/site-policy/privacy-policies/github-general-privacy-statement>.

## Children

Cutcrow isn't directed at children under 13, and we don't knowingly collect information from
anyone.

## Your rights

Because we don't hold your projects, chats or usage data, there's usually nothing on our side to
access or delete. For your purchase record, contact Gumroad or us. Depending on where you live
(for example under the UAE's Personal Data Protection Law, the GDPR or the CCPA), you may have
rights to access, correct or delete personal information we hold about you; email us and we'll
help.

## Changes

If we change this policy, we'll update the date at the top and describe important changes in the
release notes. If a change means Cutcrow starts sending something new, we'll say so first.

## Contact

Email: cutcrow.support@gmail.com
