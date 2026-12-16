# Global Scope: how to put it online (free, about 15 minutes)

Global Scope is a news website set over a view of Earth from space. It has
three sections, side by side at the top:

- **Global**: top outlets from major countries around the world.
- **National**: pick a country (16 included) to see its top outlets.
- **Local**: type a US city or state to see its local TV newsrooms
  (all 50 states and Washington, DC).

Each outlet gets a ranked row of short-video cards with the outlet's own
headline and a short description. Hover over a card with a mouse, or tap it once
on a phone, and a muted 10-second preview plays. Tap or click again to watch the
full video on the outlet's official YouTube channel. The arrow at the end of a
row shows the next 10 stories.

## How outlets are ranked

Every outlet is ranked by website traffic using the **Tranco list**
(tranco-list.eu). It's a research ranking of website popularity built from
Cloudflare Radar, Google's Chrome UX Report and other traffic sources, and it
is updated daily. The site downloads the newest list on every update.

Exact daily visitor counts (Similarweb, Comscore) are paid data for most
outlets, especially local TV stations, so they can't be used for every outlet.
Where Similarweb has published a number, the site shows the average daily visits
next to the outlet as well. Google Analytics numbers are private to each outlet.

## What's in this folder

| File | What it does |
|---|---|
| `index.html` | The website itself |
| `stars.jpg`, `stars-small.jpg` | The starfield and sun behind the Earth photo |
| `earth-iss.jpg` | NASA photo of Earth from the International Space Station (downloaded automatically on the first run) |
| `outlets.json` | **Every outlet, country and city.** Edit this to add or remove outlets. |
| `manifest.webmanifest`, `icon-*.png`, `icon.svg` | Let people add the site to their phone's home screen like an app |
| `scripts/fetch-news.mjs` | Collects the latest official videos from each outlet |
| `.github/workflows/update-news.yml` | Runs the collector every 30 minutes, for free |

## Put it online with GitHub (free)

1. Make a free account at github.com.
2. Click **+** at the top right, then **New repository**. Name it `globalscope`, make it **Public**, and click **Create repository**.
3. On the new page, click **uploading an existing file**. Drag in **everything inside this folder**, including the `.github` and `scripts` folders, then click **Commit changes**.
   (If your computer hides the `.github` folder, press Cmd+Shift+. on a Mac, or turn on "Hidden items" in Windows File Explorer.)
4. Go to **Settings → Pages**. Under "Branch", choose `main` and `/ (root)`, then click **Save**.
5. Go to **Settings → Actions → General**. Under "Workflow permissions", choose **Read and write permissions**, then click **Save**.
6. Go to the **Actions** tab, click **Update news**, then **Run workflow**. The first run takes about 10 minutes because it finds every outlet's YouTube channel; after that, runs are quicker.
7. Your site is live at `https://YOUR-USERNAME.github.io/globalscope/`.

If an outlet shows "No official videos" after the first run, open the run in
the **Actions** tab: any outlet whose channel couldn't be found is marked ✗.
Add its YouTube handle (the part after `@` in its channel address) as the third
item on its line in `outlets.json`.

## Put it on your phone

Open the site on your phone.
- **iPhone (Safari):** tap Share, then **Add to Home Screen**.
- **Android (Chrome):** tap the ⋮ menu, then **Add to Home screen** or **Install app**.

## Adding an outlet, country or city

Open `outlets.json`. Each outlet is one line:
`["Name", "website.com", "YouTubeHandle"]`. The handle can be left as `""`;
the updater finds it from the outlet's website.

## The Android app and paid widget

See **ANDROID-APP.md**.
