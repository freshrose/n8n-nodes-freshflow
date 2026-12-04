import { createHmac, timingSafeEqual } from 'crypto';
import type {
	IDataObject,
	IHookFunctions,
	INodeType,
	INodeTypeDescription,
	IWebhookFunctions,
	IWebhookResponseData,
} from 'n8n-workflow';
import { NodeConnectionTypes, NodeOperationError } from 'n8n-workflow';

import { freshflowApiRequest, loadOptions } from '../Freshflow/GenericFunctions';

/**
 * FreshFlow signs every delivery: X-Webhook-Signature = "sha256=" + hex
 * HMAC-SHA256(event + id + raw body, subscription secret).
 */
export const expectedSignature = (secret: string, eventName: string, eventId: string, rawBody: string | Buffer): string =>
	'sha256=' + createHmac('sha256', secret).update(`${eventName}${eventId}`).update(rawBody).digest('hex');

export const isValidSignature = (
	secret: string,
	eventName: string,
	eventId: string,
	rawBody: string | Buffer,
	received: string | undefined,
): boolean => {
	if (!received) return false;
	const expected = Buffer.from(expectedSignature(secret, eventName, eventId, rawBody));
	const actual = Buffer.from(String(received));
	return expected.length === actual.length && timingSafeEqual(expected, actual);
};

/**
 * FreshFlow delivers each event once, right after it happened (no retries), and
 * occurredAt is inside the signed body. An older delivery, or an event id seen
 * already, is a replay of a captured request and does not start the workflow.
 */
export const MAX_AGE_MS = 60 * 60 * 1000;
const SEEN_IDS = 200;

export const isFresh = (occurredAt: unknown, now = Date.now()): boolean => {
	const time = Date.parse(String(occurredAt ?? ''));
	return Number.isFinite(time) && time <= now + 5 * 60 * 1000 && now - time <= MAX_AGE_MS;
};

const FORBIDDEN =
	"Instant triggers can be switched on by the firm's Owner or root account, an administrator or a user with the \"webhooks manager\" role. Use an API key of such a user.";

export class FreshflowTrigger implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'FreshFlow Trigger',
		name: 'freshflowTrigger',
		icon: { light: 'file:../../icons/freshflow.svg', dark: 'file:../../icons/freshflow.svg' },
		group: ['trigger'],
		version: 1,
		subtitle: '={{$parameter["events"].join(", ")}}',
		description: 'Starts the workflow the moment something happens in FreshFlow',
		defaults: { name: 'FreshFlow Trigger' },
		inputs: [],
		outputs: [NodeConnectionTypes.Main],
		credentials: [{ name: 'freshflowApi', required: true }],
		webhooks: [{ name: 'default', httpMethod: 'POST', responseMode: 'onReceived', path: 'webhook' }],
		properties: [
			{
				displayName: 'Event Names or IDs',
				name: 'events',
				type: 'multiOptions',
				typeOptions: { loadOptionsMethod: 'getEventNames' },
				required: true,
				default: [],
				description:
					'Won, lost, finished and the offer and invoice statuses fire on the move into that state only. Choose from the list, or specify IDs using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
			},
			{
				displayName:
					'FreshFlow delivers only to a public https address: n8n must be reachable from the internet (WEBHOOK_URL).',
				name: 'notice',
				type: 'notice',
				default: '',
			},
		],
	};

	methods = { loadOptions };

	webhookMethods = {
		default: {
			async checkExists(this: IHookFunctions): Promise<boolean> {
				const staticData = this.getWorkflowStaticData('node');
				if (staticData.webhookId === undefined) return false;

				const url = this.getNodeWebhookUrl('default');
				const events = [...(this.getNodeParameter('events') as string[])].sort();
				const subscriptions = ((await freshflowApiRequest.call(this, 'GET', '/webhooks')) as IDataObject[]) ?? [];
				const mine = subscriptions.find((row) => Number(row.uid) === Number(staticData.webhookId));
				if (
					mine &&
					!mine.disabled &&
					mine.url === url &&
					JSON.stringify([...((mine.events as string[]) ?? [])].sort()) === JSON.stringify(events)
				) {
					return true;
				}

				// gone, switched off (410) or for other events: create a fresh one
				if (mine) {
					await freshflowApiRequest.call(this, 'DELETE', `/webhooks/${String(staticData.webhookId)}`, { ignore: [404] });
				}
				delete staticData.webhookId;
				delete staticData.webhookSecret;
				return false;
			},

			async create(this: IHookFunctions): Promise<boolean> {
				const url = this.getNodeWebhookUrl('default') as string;
				if (!/^https:\/\//i.test(url)) {
					throw new NodeOperationError(
						this.getNode(),
						`FreshFlow delivers only to a public https address, not to ${url}. Set WEBHOOK_URL of this n8n to its public https address.`,
					);
				}
				const events = this.getNodeParameter('events') as string[];
				const data = (await freshflowApiRequest.call(this, 'POST', '/webhooks', {
					body: { url, events, name: 'n8n' },
					forbidden: FORBIDDEN,
				})) as IDataObject;

				const staticData = this.getWorkflowStaticData('node');
				staticData.webhookId = data.uid;
				staticData.webhookSecret = data.secret;
				return true;
			},

			async delete(this: IHookFunctions): Promise<boolean> {
				const staticData = this.getWorkflowStaticData('node');
				if (staticData.webhookId !== undefined) {
					// already gone in FreshFlow (404): nothing left to remove
					await freshflowApiRequest.call(this, 'DELETE', `/webhooks/${String(staticData.webhookId)}`, { ignore: [404] });
					delete staticData.webhookId;
					delete staticData.webhookSecret;
				}
				return true;
			},
		},
	};

	async webhook(this: IWebhookFunctions): Promise<IWebhookResponseData> {
		const request = this.getRequestObject();
		const body = this.getBodyData() as IDataObject;
		const staticData = this.getWorkflowStaticData('node');
		const secret = staticData.webhookSecret as string | undefined;

		if (!request.rawBody) await request.readRawBody();
		const signature = request.header('x-webhook-signature');
		if (
			!secret ||
			!request.rawBody ||
			!isValidSignature(secret, String(body.event ?? ''), String(body.id ?? ''), request.rawBody, signature)
		) {
			this.getResponseObject().status(401).send('Invalid signature').end();
			return { noWebhookResponse: true };
		}

		const eventId = String(body.id ?? '');
		const seen = Array.isArray(staticData.seenEventIds) ? (staticData.seenEventIds as string[]) : [];
		if (!isFresh(body.occurredAt) || seen.includes(eventId)) {
			// answered 200 so a replayer learns nothing, but the workflow does not run
			this.getResponseObject().status(200).send('Ignored: stale or repeated delivery').end();
			return { noWebhookResponse: true };
		}
		staticData.seenEventIds = [...seen, eventId].slice(-SEEN_IDS);

		return { workflowData: [this.helpers.returnJsonArray(body)] };
	}
}
