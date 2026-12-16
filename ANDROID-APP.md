# Global Scope Android app and paid widget

## What it does

- **The app is free.** It opens the Global Scope website full-screen, with a
  "Get the widget" button.
- **The home-screen widget is the paid part.** It shows a scrolling list of top
  video headlines with thumbnails for Global, a chosen country or a chosen local
  area. Tapping a story opens the full video. It refreshes every 30 minutes on
  its own, even when the app is closed.
- **Pricing:** the widget is free for the first 30 days after install, then:
  - $5 a month (subscription)
  - $50 a year (subscription)
  - $75 once for lifetime

The app code is in the `android` folder. GitHub builds it for you: every time
something in that folder changes, the **Build Android app** workflow runs and
produces the files under **Actions → the latest run → Artifacts**:
- `app-debug.apk`: a test version you can install on your own phone.
- `app-release.aab`: the file you upload to Google Play (only built once the signing key is added, see step 2).

## 1. Put the website online first

Follow README.md. The app loads your website, so it needs to be live.

## 2. Add the signing key to GitHub (one time)

Google Play only accepts apps signed with your private key. It's in the
separate **GlobalScope-signing-key-PRIVATE.zip**. **Never upload that zip or
its files into your repository.** Keep a backup copy somewhere safe, like a
password manager or a USB drive.

In your GitHub repository: **Settings → Secrets and variables → Actions →
New repository secret**. Add two secrets:
- Name `SIGNING_KEY`: paste everything inside `SIGNING_KEY.txt`
- Name `KEYSTORE_PASSWORD`: paste everything inside `KEYSTORE_PASSWORD.txt`

Then go to **Actions → Build Android app → Run workflow**.

## 3. Google Play Console (one time)

1. Sign up at play.google.com/console ($25 one-time, plus an ID check).
2. **Payments profile:** set one up so you can get paid (Play Console → Setup → Payments profile).
3. **Create app:** name "Global Scope", type App, Free. (The app is free; the
   widget is sold inside it.)
4. **Upload** `app-release.aab` to a **Closed testing** track.
5. **Create the products** (Monetize → Products). The IDs must match exactly:
   - **Subscriptions → Create subscription**, Product ID `widget_pro`, name "Global Scope widget".
     - Add a base plan with ID `monthly`, auto-renewing, every 1 month, $5.00.
     - Add a base plan with ID `yearly`, auto-renewing, every 1 year, $50.00.
     - Activate both.
   - **In-app products → Create product**, Product ID `widget_lifetime`, name "Global Scope widget – lifetime", $75.00. Activate it.
6. **Store listing:** use the privacy policy link
   `https://YOUR-USERNAME.github.io/globalscope/privacy.html` (put your contact email in `privacy.html` first).
7. **Testing rule for new personal accounts:** at least 12 testers must stay
   opted in to your closed test for 14 days in a row before you can apply to
   publish to everyone. Friends and family on Android phones count. Add their
   Gmail addresses as testers and send them the opt-in link.
8. After the 14 days, apply for **production access**, then publish.

## Testing purchases without being charged

Play Console → Settings → **License testing**: add your own Gmail address. Your
test purchases then go through without real charges.

## Changing prices later

Prices are set in Play Console, not in the app, so you can change them any
time without a new app version.
