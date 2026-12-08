# @freshflow/n8n-nodes-freshflow

[n8n](https://n8n.io) community nodes for [FreshFlow](https://www.freshflow.cz) CRM.

- **FreshFlow Trigger**: starts a workflow the moment something happens in FreshFlow.
  - Covers contacts, business cases, calendar events, tasks, offers and invoices.
  - Events include created, updated, deleted, won or lost, finished, sent, approved, rejected, issued, paid, overdue and cancelled.
  - Activating the workflow subscribes in FreshFlow; deactivating it unsubscribes.
  - Every delivery's signature is verified. Forged, altered, stale or repeated deliveries do not start the workflow.
- **FreshFlow**: actions for these resources:

| Resource | Operations |
|---|---|
| Contact | Create, Update, Get, Find (exact e-mail or text), Add Tags, Remove Tags |
| Business Case | Create, Update (incl. status), Get, Find |
| Offer | Create (from the case's products or from items), Get, Find, Update (status, name, validity), Send (PDF by e-mail) |
| Invoice | Issue (in the connected accounting system), Get, Get Many |
| Project | Create, Create From Template, Update, Get, Find |
| Task | Create, Update (incl. a result that finishes it), Delete |
| Calendar Event | Create, Update, Delete |
| Comment | Create (on a business case, task or project) |
| Document | Upload (from binary input), Get Many |
| Tag | Create, Find |

Dropdowns are loaded from your FreshFlow: calendars, activity types, statuses, results, users, tags, products, project templates, and document types and methods.

## Installation

In n8n: **Settings → Community Nodes → Install**, then enter `@freshflow/n8n-nodes-freshflow`.

See the [n8n community nodes documentation](https://docs.n8n.io/integrations/community-nodes/installation/) for details.

## Credentials

- **FreshFlow Address**: the address you sign in at, e.g. `https://app.calendee.cz`.
- **API Key**: in FreshFlow open **Settings → Integrations → API keys → New API key**. The key starts with `ffk_`.
  - It is shown only once, so copy it when it appears.
  - Deleting it in the same list revokes it immediately.
  - The nodes send the key only to the FreshFlow address above.

The **trigger** needs an API key of a user who may manage webhooks: the firm's Owner or root account, an administrator, or a user with the "webhooks manager" role.

### FreshFlow Trigger setup

FreshFlow delivers webhooks only to a **public https** address, so your n8n must be reachable from the internet. On self-hosted n8n set `WEBHOOK_URL` to its public https address; n8n Cloud works out of the box. Actions work without this. Activating the workflow subscribes in FreshFlow and deactivating it removes the subscription.

## Development

```bash
npm ci
npm run lint
npm run build
npm test
```

Releases are published to npm with provenance by GitHub Actions (`.github/workflows/publish.yml`) when a version tag is pushed, e.g. `0.1.0`.

## License

[MIT](LICENSE)
