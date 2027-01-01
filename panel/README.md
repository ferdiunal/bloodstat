# The panel

A second dashboard for Bloodstat, made with [PanelUI](https://panelui.dev). It is one app for iPhones, Android phones and the browser, in Turkish and in English. It takes the place of Bloodstat's own pages, at the same addresses, and Bloodstat itself stays as it is.

| Page | What you can do there |
| --- | --- |
| Overview | Compare with the time before, press a page, a source or a device to see only that, and see your saved charts |
| Live events | Watch events come in, look through the older ones, and open one to see everything in it |
| Trends, Funnels, Retention | Build a chart, keep a link to it, and add it to the overview |
| Heatmaps | See where people click, move and how far they scroll, on a picture of the page itself, for computers and phones |
| Replays | Find a visit and play it, at up to eight times the speed. Press something that happened to see it |
| People, Cohorts | Look somebody up, go through their visits, and make groups of people |
| Flags | Make a flag, turn it on or off, and drag how many people get it |
| Experiments, Surveys | Make one, see who is ahead and how sure that is, pause, stop, and give everybody the better variant |
| Errors | See what breaks and where in the code, and mark it as solved |
| Queries | See what your server asks its database, in which request or background job, and open the line of code. It is there once [your server sends that](#queries) |
| AI costs, SQL | See what your AI calls cost, read a conversation step by step, and ask anything else |
| Set up | Copy the code for your site and your coding agent, take the token of an app you have, and turn recording on or off |

Links to pages below `/panel`, where the panel was before, lead to the new addresses.

## Filters

Every list and every chart has the same filters, which work like the advanced ones of [tablecn](https://tablecn.com/?filterMode=advanced):

- As many conditions as you like, and either all of them have to fit or one is enough.
- Every property of your events and your people is there, next to what Bloodstat knows itself. You choose its values from a list with counts, or type your own.
- Text, numbers, dates and yes or no each have their own ways to compare, such as "contains", "is between", "in the last 7 days" and "is empty".
- Lists sort by several columns, and events and people can show any property as a column. With Shift, a press on a second column adds it to the order.
- All of it stands in the address, so a link shows the same to somebody else. From one page with events to the next, the filters come along.

Events and people are filtered by Bloodstat, among all there are. The other lists are short, so the browser does it. Trends, funnels and retention can't be filtered by the name of an event, its time or the ID of a person, because Bloodstat's questions have no place for that. The page says so if you try.

## Queries

The page **Queries** shows four events that your server sends with any library of PostHog, or to `/batch/` itself. It isn't in the menu until the first `db query` has come.

| Event | One for each | Properties that the page reads |
| --- | --- | --- |
| `backend request` | request | `method`, `route`, `status`, `duration_ms`, `db_count`, `db_ms`, `surface`, `truncated_events`. `nested` is true for a request that another one made on the same server |
| `background job` | job from a queue, or turn of one that runs by the clock | `job`, `job_kind` (`queue` or `periodic`), `outcome` (`succeeded`, `failed`, `retried`, `cancelled`), `failed`, `error_type`, `wait_ms`, `duration_ms`, `db_count`, `db_ms`, `truncated_events`. `detail` is false if its queries were left out, and `sampled` is true for one that only shows what a turn without work looks like, and counts nowhere |
| `background idle` | minute in which a job looked and found nothing to do | `job`, `runs`, `db_count` |
| `db query` | query in one of them | `summary` (its name), `source` (`src/orders/list.rs:42`), `statement` (the SQL, without values), `fingerprint` (the same for the same SQL), `table`, `operation`, `sql_outcome` (`success` or `error`), `duration_ms`, `offset_ms` (since its request or job began) |

All of them have `trace_id`, which a request and the jobs that come of it share, `run_id`, which is another one for each of those, and `version`, `store` and `tenant_id` if you have them. `redis command` with `operation` and `namespace` is shown in a request too.

`SOURCE_URL` makes links of the sources, such as `https://github.com/you/app/blob/{version}/{file}#L{line}`. Everybody who can sign in to the panel gets to see that address, with [several tenants](../tenants/README.md) those of each of them, and nobody else.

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

Open http://localhost:8080, and sign in with the key that Bloodstat printed.

`serve.mjs` needs nothing from `node_modules`. It serves `dist`, and passes on to Bloodstat what isn't a page: everything that SDKs send, the API, and whatever changes something. Apps use the address of the panel as their `api_host`.

| Variable | What it is | If you leave it out |
| --- | --- | --- |
| `BLOODSTAT_URL` | Where Bloodstat is | `http://localhost:7777` |
| `PORT` | Where the panel listens | `8080` |
| `HOST` | `0.0.0.0` lets other computers in | `127.0.0.1` |
| `SOURCE_URL` | [Where to read the code](#queries) that a query comes from | Sources can only be copied |

## With Docker

This starts Bloodstat and the panel together:

```bash
cd panel
docker compose up -d
```

Open http://localhost:8080. Bloodstat makes a key when it starts for the first time, and this shows it:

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

The panel and Bloodstat share one address, because the panel uses the login of Bloodstat. Its cookie can't be read by scripts, and the browser keeps no key.

Copy `serve.mjs` and `dist` to the server, for example to `/srv/panel`. Nothing else is needed but Node. This is `/etc/systemd/system/bloodstat-panel.service`:

```
[Service]
ExecStart=/usr/bin/node /srv/panel/serve.mjs
Environment=BLOODSTAT_URL=http://localhost:7777 PORT=8080
DynamicUser=yes
Restart=always

[Install]
WantedBy=multi-user.target
```

```bash
systemctl enable --now bloodstat-panel
```

Then let your web server pass everything on to the panel instead of Bloodstat. With Caddy:

```
stats.yourcompany.com {
	reverse_proxy localhost:8080
}
```

With nginx it is the address in `proxy_pass` that changes, to `http://localhost:8080`.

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

This passes the API on, so that the login works while you change things. The address is http://localhost:8081.

```bash
npm test
```

```bash
npm run typecheck
```

- `app/` has one file for each page, and its address is its place in the folder.
- `components/` has what pages share, and `lib/` has everything without a look: the API, the SQL and the numbers.
- `lib/table.ts` has the filters, `lib/where.ts` makes SQL of them, and `components/table.tsx` is the table of every list.
- `components/player.dom.tsx` and `components/heatmap.dom.tsx` show websites, so on a phone they run in a browser inside the app. They get everything they need from the page around them.
- `global.css` has the colours.
