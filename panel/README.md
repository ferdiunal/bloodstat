# The panel

A second dashboard for Bloodstat, made with [PanelUI](https://panelui.dev). It is one app for iPhones, Android phones and the browser, in Turkish and in English. It only talks to [the API](../docs/api.md), so Bloodstat itself stays as it is, and its own pages keep working next to it.

| Page | What you can do there |
| --- | --- |
| Overview | Compare with the time before, press a page, a source or a device to see only that, and see your saved charts |
| Live events | Watch events come in, look through the older ones, and open one to see everything in it |
| Trends, Funnels, Retention | Build a chart, keep a link to it, and add it to the overview |
| Replays | Find a visit. Bloodstat's own player opens it |
| People, Cohorts | Look somebody up, and go through their visits |
| Flags | Turn a flag on or off, and drag how many people get it |
| Experiments, Surveys | See who is ahead and how sure that is, pause, stop, and give everybody the better variant |
| Errors | See what breaks and where in the code, and mark it as solved |
| AI costs, SQL | See what your AI calls cost, and ask anything else |

To make cohorts, experiments and surveys, and for heatmaps, the panel sends you to Bloodstat's own pages.

## Filters

Every list and every chart has the same filters, which work like the advanced ones of [tablecn](https://tablecn.com/?filterMode=advanced):

- As many conditions as you like, and either all of them have to fit or one is enough.
- Every property of your events and your people is there, next to what Bloodstat knows itself. You choose its values from a list with counts, or type your own.
- Text, numbers, dates and yes or no each have their own ways to compare, such as "contains", "is between", "in the last 7 days" and "is empty".
- Lists sort by several columns, and events and people can show any property as a column. With Shift, a press on a second column adds it to the order.
- All of it stands in the address, so a link shows the same to somebody else. From one page with events to the next, the filters come along.

Events and people are filtered by Bloodstat, among all there are. The other lists are short, so the browser does it. Trends, funnels and retention can't be filtered by the name of an event, its time or the ID of a person, because Bloodstat's questions have no place for that. The page says so if you try.

## Language

The panel begins in Turkish. Somebody can change that to English where they sign in or in the settings, and the device remembers it. The texts stand in English in the code, and `lib/tr.ts` has the Turkish ones. A test finds those that are missing. The names of your own events stay as they are in your code, and a few words of Bloodstat itself stay English, such as what is wrong in a question in SQL.

## Try it

You need Node 22.13 or newer, and a Bloodstat that runs, such as `./bloodstat demo`.

```bash
cd panel
npm ci
npm run build
npm run serve
```

Open http://localhost:8080/panel, and sign in with the key that Bloodstat printed.

`serve.mjs` needs nothing from `node_modules`. It serves `dist`, and passes everything else on to Bloodstat:

| Variable | What it is | If you leave it out |
| --- | --- | --- |
| `BLOODSTAT_URL` | Where Bloodstat is | `http://localhost:7777` |
| `PORT` | Where the panel listens | `8080` |
| `HOST` | `0.0.0.0` lets other computers in | `127.0.0.1` |

## With Docker

This starts Bloodstat and the panel together:

```bash
cd panel
docker compose up -d
```

Open http://localhost:8080/panel. Bloodstat makes a key when it starts for the first time, and this shows it:

```bash
docker compose logs bloodstat
```

To choose the key yourself, set `BLOODSTAT_KEY` before you start it. Everything is stored in the volume `bloodstat`, the same one as in the [server guide](../docs/server.md). If a container from there still runs, stop it first.

Only the computer itself can open it, because the key needs a connection with a certificate. Let Caddy or nginx pass `https://stats.yourcompany.com` on to `localhost:8080`. `PANEL_ADDRESS=0.0.0.0:8080` opens it to everybody without one.

If you have a Bloodstat already, the image of the panel is enough. In the folder `panel`:

```bash
docker build -t bloodstat-panel .
```

```bash
docker run -d --restart always -p 127.0.0.1:8080:8080 -e BLOODSTAT_URL=http://10.0.0.5:7777 bloodstat-panel
```

On Linux, for a Bloodstat on the same computer without Docker:

```bash
docker run -d --restart always --network host -e HOST=127.0.0.1 -e BLOODSTAT_URL=http://localhost:7777 bloodstat-panel
```

The image has Node and the finished panel in it, and nothing else. It takes the same variables as above, and doesn't run as root.

For many tenants, each with their own data, start the one in [tenants](../tenants/README.md) instead.

## On a server

With Docker you don't need this part.


The panel and Bloodstat have to share one address, because the panel uses the login of Bloodstat. Its cookie can't be read by scripts, and the browser keeps no key.

Copy `dist` to the server, for example to `/srv/panel`. With Caddy:

```
stats.yourcompany.com {
	handle_path /panel* {
		root * /srv/panel
		try_files {path} /index.html
		file_server
	}
	handle {
		reverse_proxy localhost:7777
	}
}
```

With nginx, inside the `server` that already passes requests on to Bloodstat:

```nginx
location /panel {
    alias /srv/panel;
    try_files $uri /panel/index.html;
}
```

To use another path than `/panel`, change `baseUrl` in `app.json` and `BASE` in `serve.mjs`, and build again.

## On a phone

```bash
npm start
```

Scan the code with [Expo Go](https://expo.dev/go), or make an app of your own with `npx expo run:ios` or `npx expo run:android`. Then type in the address of your Bloodstat and your key. You can also paste the whole link that Bloodstat prints, with `/login?key=` in it. The phone keeps the key in its keychain.

Use an address with `https`. With plain `http`, others could read your key on the way, and phones mostly refuse it in a finished app.

## Work on it

```bash
BLOODSTAT_URL=http://localhost:7777 npm run web
```

This passes the API on, so that the login works while you change things. The address is http://localhost:8081, without `/panel`.

```bash
npm test
```

```bash
npm run typecheck
```

- `app/` has one file for each page, and its address is its place in the folder.
- `components/` has what pages share, and `lib/` has everything without a look: the API, the SQL and the numbers.
- `lib/table.ts` has the filters, `lib/where.ts` makes SQL of them, and `components/table.tsx` is the table of every list.
- `global.css` has the colours.
