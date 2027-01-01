# The panel

A second dashboard for Bloodstat, made with [PanelUI](https://panelui.dev). It is one app for iPhones, Android phones and the browser. It only talks to [the API](../docs/api.md), so Bloodstat itself stays as it is, and its own pages keep working next to it.

| Page | What you can do there |
| --- | --- |
| Overview | Compare with the time before, filter by page, source, country, device and more, and see your saved charts |
| Live events | Watch events come in, and open one to see everything in it |
| Trends, Funnels, Retention | Build a chart, keep a link to it, and add it to the overview |
| Replays | Find a visit. Bloodstat's own player opens it |
| People, Cohorts | Look somebody up, and go through their visits |
| Flags | Turn a flag on or off, and drag how many people get it |
| Experiments, Surveys | See who is ahead and how sure that is, pause, stop, and give everybody the better variant |
| Errors | See what breaks and where in the code, and mark it as solved |
| AI costs, SQL | See what your AI calls cost, and ask anything else |

To make cohorts, experiments and surveys, and for heatmaps, the panel sends you to Bloodstat's own pages.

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

## On a server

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
- `global.css` has the colours.
