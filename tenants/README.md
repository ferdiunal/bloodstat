# Many tenants

One address for all your customers, and a Bloodstat of their own for each. Your app makes a tenant with its own id and name, and gets the `phc_` token for it back. Events with that token are only ever seen by that tenant.

Bloodstat itself isn't changed for this. Every tenant has its own program and its own folder, and `server.mjs` stands in front and knows who is who. For websites, SDKs, the [panel](../panel/README.md) and PostHog's tools it looks like a single Bloodstat.

## Start it

With Docker, together with the panel:

```bash
cd tenants
echo "TENANTS_KEY=$(openssl rand -hex 32)" > .env
docker compose up -d
```

The panel is at http://localhost:8080/panel, and the API for tenants at http://localhost:8080/v1/tenants. Only the computer itself can open them. Let Caddy or nginx pass `https://stats.yourcompany.com` on to `localhost:8080`.

**If you have a Bloodstat already** from `panel/compose.yaml` or the [server guide](../docs/server.md), this goes on with its volume. Its data, key and tokens stay as they are, and it becomes the main Bloodstat next to the tenants. You can also go back, and the tenants then wait in their folders.

Without Docker, you need Node 22 and the program `bloodstat`:

```bash
TENANTS_KEY=$(openssl rand -hex 32) node tenants/server.mjs
```

| Variable | What it is | If you leave it out |
| --- | --- | --- |
| `TENANTS_KEY` | The secret of your app for `/v1/tenants`, of at least 32 characters | It doesn't start |
| `TENANTS_MAKE_KEY` | A second secret, that can [only make tenants](#a-key-that-can-only-make-tenants), of at least 32 characters | There is no such key |
| `BLOODSTAT_KEY` | The key of the main Bloodstat | It makes one |
| `BLOODSTAT_POSTGRES` | A [copy in Postgres](../docs/postgres.md), for the main Bloodstat only | No copy |
| `BLOODSTAT_DATA` | The folder for everything | `bloodstat-data` |
| `BLOODSTAT_PROGRAM` | Where the program is | `bloodstat` |
| `IDLE_MINUTES` | A tenant without requests for this long is put to sleep. `0` never does that | `15` |
| `KEEP_DAYS` | Delete events and recordings that are older, for everybody | Keep everything |
| `TZ` | The time zone in which days begin, for everybody | That of the server |
| `PORT`, `HOST` | Where it listens | `7777`, `127.0.0.1` |

## The API

Every request needs `Authorization: Bearer TENANTS_KEY`. Only call it from your server, and never from a browser.

### Make a tenant

```bash
curl -X POST https://stats.yourcompany.com/v1/tenants \
  -H "Authorization: Bearer $TENANTS_KEY" -H 'Content-Type: application/json' \
  -d '{"id": "42", "name": "Van Helsing Supplies"}'
```

```json
{
  "id": "42",
  "name": "Van Helsing Supplies",
  "api_token": "phc_…",
  "created_at": "2027-01-01T08:15:23.467Z",
  "updated_at": "2027-01-01T08:15:23.467Z"
}
```

- **`id`** is the one from your app: 1 to 64 letters, digits or `. _ : @ -`. A number is fine too, and comes back as text. `Ab` and `ab` are two tenants.
- **`name`** has 1 to 200 characters. The panel shows it.
- **`api_token`** is what the website of this tenant needs. It is public, and can only send events.
- **Asking twice is safe.** The first time the answer is `201`. With an id that is there already it is `200`, with the same token, and the name becomes the one you sent. If you got no answer, send the same again. If you only want a new one, send the header `If-None-Match: *`, and an id that is there already is answered with `412`.

If two of your systems have the same ids, such as a test system and the real one, give each its own server, or put something in front of the id.

### A key that can only make tenants

`TENANTS_KEY` opens everything of everybody. If your app only has to make tenants, give it another secret, in `TENANTS_MAKE_KEY`, and keep `TENANTS_KEY` to yourself. Use it in the same way:

- **It can do `POST /v1/tenants`, and nothing else.** It gets the token of the tenant back, which is public anyway. It can also give a tenant another name, because asking again does that.
- **Anything else is answered with `403`**, such as the list of tenants, the key of one, or deleting one. It doesn't open the panel either.

### The others

| Request | What it does | Answer |
| --- | --- | --- |
| `GET /v1/tenants` | All tenants, the oldest first | `200` `{"count": 1, "results": […]}` |
| `GET /v1/tenants/42` | One tenant, with its token | `200`, the same form as above |
| `PATCH /v1/tenants/42` with `{"name": "…"}` | Another name | `200`, the same form as above |
| `GET /v1/tenants/42/key` | The secret key that opens the panel for this tenant | `200` `{"id": "42", "key": "key_…"}` |
| `DELETE /v1/tenants/42` | The token and key stop working at once. The data is put away in `tenants.deleted` | `204` |
| `DELETE /v1/tenants/42?erase=true` | The same, and the data is erased for good | `204` |

### When something is wrong

The answer says what, in the same form as PostHog's: `{"type": "…", "code": "…", "detail": "…", "attr": "name"}`.

| Status | `code` | What to do |
| --- | --- | --- |
| `400` | `invalid_input`, `invalid_json` | Correct it. `attr` says whether it is the `id` or the `name` |
| `401` | `not_authenticated` | The `TENANTS_KEY` is missing or wrong |
| `403` | `permission_denied` | The `TENANTS_MAKE_KEY` can't do this |
| `404` | `not_found` | There is no such tenant |
| `405` | `method_not_allowed` | The address is right, and the method isn't |
| `412` | `already_exists` | Only with `If-None-Match: *`. Take another id |
| `502`, `503` | `unreachable`, `not_ready` | Send the same again in a few seconds |

## What a tenant does with it

**The website** sends events with the token, to the same address for everybody:

```js
posthog.init('phc_…', { api_host: 'https://stats.yourcompany.com', defaults: '2025-11-30' });
```

**The panel** opens with the key of the tenant, at `https://stats.yourcompany.com/panel`. Your app can also send somebody there signed in:

```
https://stats.yourcompany.com/login?key=key_…&next=/panel
```

The key is in that address, so only make it at the moment somebody asks for it, and don't put it in an email. Whoever has the key can read and change everything of this tenant, and nothing of another.

## All tenants in the panel

Sign in to the panel with `TENANTS_KEY` instead of the key of a tenant. It then begins with the list of all tenants, where you can search, filter and sort. Press one to open it, and press its name at the top of the menu to come back to the list. The main Bloodstat has a button there too.

You can also make tenants there yourself, and **Manage** has the rest for each: another name, the token for its site, the key and a login link for its panel, and how to delete it. Your app isn't told about any of this:

- If you make a tenant that your app will have too, give it the id from there. When your app asks for that id later, it gets the same tenant with the same token. Without an id it gets one that begins with `panel-`.
- Your app's name for a tenant wins the next time it sends one.
- When you delete a tenant that your app still has, its site keeps sending events with a token that is refused. If your app asks for the id again, it gets a new tenant with a new token.

About being signed in like this:

- **The secret doesn't stay in the browser.** A cookie that scripts can't read says for 30 days that you are the admin. Only the panel can use it, and no other website, not even one on the same domain. With another `TENANTS_KEY` it ends at once. The app on a phone keeps the secret in the keychain.
- **A browser has one tenant open at a time.** If you open another one in a second tab, the first tab asks whether to stay with its own or go along. Until then it shows and changes nothing of the other.
- **Bloodstat's own pages**, such as `/setup`, show the tenant that is open in the panel.

Only people who may see everything should have `TENANTS_KEY`. Give everybody else the key of their tenant.

## How it works

- **Who is who:** SDKs send the token with their events, programs send a key, and browsers have a cookie. Each leads to one tenant, and that tenant's own Bloodstat checks it again. What belongs to nobody goes to the main Bloodstat.
- **Sleep:** an idle Bloodstat takes about 1 MB of memory, and starts in some 15 ms. So a quiet tenant is stopped, and its next event starts it again. Nothing gets lost in between.
- **On the disk:** the main Bloodstat is in the data folder itself, and each tenant in `tenants/`. Stop the server and copy the whole folder for a backup. To bring a deleted tenant back, stop it too, and move its folder from `tenants.deleted/` to `tenants/` without the number at the end of its name.
- **One computer:** all tenants are on the same one. On a machine with 4 cores, 400 tenants that were all awake with a few events each took 384 MB together, and the front passed on about 8,000 events a second. What a tenant needs grows with its events, as in the [server guide](../docs/server.md).

## Test it

The tests start the real Bloodstat, and look above all whether anybody can see something of somebody else:

```bash
BLOODSTAT_PROGRAM=/path/to/bloodstat node --test tenants/test/*.test.mjs
```
