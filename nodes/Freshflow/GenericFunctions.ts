import type {
	IDataObject,
	IExecuteFunctions,
	IHookFunctions,
	IHttpRequestMethods,
	IHttpRequestOptions,
	ILoadOptionsFunctions,
	INodePropertyOptions,
	JsonObject,
} from 'n8n-workflow';
import { NodeApiError, NodeOperationError } from 'n8n-workflow';

export type FreshflowContext = IExecuteFunctions | IHookFunctions | ILoadOptionsFunctions;

/**
 * "app.calendee.cz", "https://app.calendee.cz/" → "https://app.calendee.cz".
 * Only http(s) without user:password; a path (an instance under a prefix) is
 * kept. null when the input is not such an address.
 */
export function normalizeBaseUrl(input: unknown): string | null {
	let value = String(input ?? '').trim();
	if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(value)) {
		value = `https://${value}`;
	}
	let url: URL;
	try {
		url = new URL(value);
	} catch {
		return null;
	}
	if ((url.protocol !== 'https:' && url.protocol !== 'http:') || url.username || url.password || !url.hostname.includes('.') && url.hostname !== 'localhost') {
		return null;
	}
	return `${url.origin}${url.pathname}`.replace(/\/+$/, '');
}

interface RequestOptions {
	qs?: IDataObject;
	body?: IDataObject | IDataObject[];
	/** the message for a 403, when the general one would not help */
	forbidden?: string;
	/** statuses that answer null instead of an error, e.g. 404 on a delete */
	ignore?: number[];
}

interface FullResponse {
	statusCode: number;
	body: unknown;
}

async function baseUrl(this: FreshflowContext): Promise<string> {
	const credentials = await this.getCredentials('freshflowApi');
	const url = normalizeBaseUrl(credentials.baseUrl);
	if (url === null) {
		throw new NodeOperationError(
			this.getNode(),
			`"${String(credentials.baseUrl)}" is not a FreshFlow address. Enter the address you sign in at, e.g. https://app.calendee.cz`,
		);
	}
	return url;
}

/**
 * FreshFlow answers {success, data, …}; returns data, or throws an error a
 * workflow author can act on.
 */
export function unwrap(this: FreshflowContext, response: FullResponse, forbidden?: string): unknown {
	let body = response.body;
	if (typeof body === 'string' && body !== '') {
		try {
			body = JSON.parse(body);
		} catch {
			// not JSON: keep the text for the error message
		}
	}
	const json = (body && typeof body === 'object' ? body : {}) as IDataObject;
	const status = response.statusCode;

	if (status >= 400 || json.success === false) {
		let message: string;
		if (status === 401) {
			message = 'The API key is invalid, expired or was revoked. Create a new one in FreshFlow (Settings → Integrations → API keys).';
		} else if (status === 403) {
			message = forbidden ?? 'This FreshFlow user is not allowed to do that.';
		} else {
			const detail = json.message ?? json.reason_phrase ?? (typeof body === 'string' ? body : '');
			message = status >= 400
				? `FreshFlow answered ${status}: ${String(detail).slice(0, 300)}`
				: `FreshFlow refused the request: ${String(json.message ?? 'unknown reason')}`;
		}
		throw new NodeApiError(this.getNode(), json as JsonObject, { message, httpCode: String(status) });
	}

	return json.data !== undefined ? json.data : body;
}

/** One call of the FreshFlow REST API (/api/v1…) with the node's API key. */
export async function freshflowApiRequest(
	this: FreshflowContext,
	method: IHttpRequestMethods,
	path: string,
	{ qs, body, forbidden, ignore }: RequestOptions = {},
): Promise<unknown> {
	const options: IHttpRequestOptions = {
		method,
		url: `${await baseUrl.call(this)}/api/v1${path}`,
		json: true,
		ignoreHttpStatusErrors: true,
		returnFullResponse: true,
	};
	if (qs && Object.keys(qs).length) options.qs = qs;
	if (body !== undefined) options.body = body;

	const response = (await this.helpers.httpRequestWithAuthentication.call(this, 'freshflowApi', options)) as FullResponse;
	if (ignore?.includes(response.statusCode)) return null;
	return unwrap.call(this, response, forbidden);
}

/** POST of a multipart form (document upload) with the node's API key. */
export async function freshflowApiUpload(this: IExecuteFunctions, path: string, form: FormData): Promise<unknown> {
	const options: IHttpRequestOptions = {
		method: 'POST',
		url: `${await baseUrl.call(this)}/api/v1${path}`,
		body: form as unknown as IDataObject,
		ignoreHttpStatusErrors: true,
		returnFullResponse: true,
	};
	const response = (await this.helpers.httpRequestWithAuthentication.call(this, 'freshflowApi', options)) as FullResponse;
	return unwrap.call(this, response);
}

/** create endpoints take an array of records and answer with an array */
export const first = (data: unknown): IDataObject => (Array.isArray(data) ? data[0] : data) as IDataObject;

/** n8n works with `id`; FreshFlow records carry `uid` */
export const withId = (record: IDataObject): IDataObject =>
	record && record.uid !== undefined && record.id === undefined ? { id: record.uid, ...record } : record;

/** drops what the user left empty, so a PATCH changes only what was filled in */
export const filled = (fields: IDataObject): IDataObject =>
	Object.fromEntries(
		Object.entries(fields).filter(([, v]) => v !== undefined && v !== null && v !== '' && !(Array.isArray(v) && v.length === 0)),
	);

/** "12, 15" or [12, 15] → [12, 15]; undefined when empty */
export const ids = (value: unknown): number[] | undefined => {
	const list = (Array.isArray(value) ? value : String(value ?? '').split(/[,;\s]+/))
		.map((v) => Number(v))
		.filter((v) => Number.isInteger(v) && v > 0);
	return list.length ? list : undefined;
};

/** a dateTime parameter → "YYYY-MM-DD" */
export const date = (value: unknown): string | undefined => (value ? String(value).slice(0, 10) : undefined);

export const num = (value: unknown): number | undefined =>
	value === undefined || value === null || value === '' ? undefined : Number(value);

// ---------------------------------------------------------------- dropdowns

const options = (rows: IDataObject[] | undefined, label = (row: IDataObject) => String(row.name ?? row.Name ?? row.uid)) =>
	(rows ?? []).map((row) => ({ name: label(row), value: row.uid as number })) as INodePropertyOptions[];

async function definitions(this: ILoadOptionsFunctions, definitionClass: string): Promise<IDataObject[]> {
	const rows = (await freshflowApiRequest.call(this, 'GET', `/definitions/records/${definitionClass}`, { qs: { limit: 500 } })) as IDataObject[];
	return (rows ?? []).filter((row) => !row.hidden);
}

const LABELS: Record<string, string> = {
	contact: 'Contact',
	businessCase: 'Business Case',
	event: 'Calendar Event',
	task: 'Task',
	offer: 'Offer',
	invoice: 'Invoice',
};

export const eventLabel = (name: string): string => {
	const [entity, action] = name.split('.');
	return `${LABELS[entity] ?? entity} ${action}`;
};

/**
 * GET /tags answers one level of the tag tree (folders and tags); walk the
 * folders, a few levels deep, for every tag the user may assign.
 */
export async function listTags(this: FreshflowContext): Promise<IDataObject[]> {
	const tags: IDataObject[] = [];
	let level: Array<number | null> = [null];
	for (let depth = 0; depth < 4 && level.length; depth += 1) {
		const next: number[] = [];
		for (const node of level) {
			const rows = (await freshflowApiRequest.call(this, 'GET', '/tags', { qs: node === null ? {} : { node } })) as IDataObject[];
			for (const row of rows ?? []) {
				if (row.type === 'folder') {
					next.push(row.uid as number);
				} else if (row.assignable !== false && row.isVisible !== false && !tags.some((tag) => tag.uid === row.uid)) {
					tags.push(row);
				}
			}
		}
		level = next;
	}
	return tags;
}

export const loadOptions = {
	async getEventNames(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
		const names = (await freshflowApiRequest.call(this, 'GET', '/webhooks/events')) as string[];
		return (names ?? []).map((name) => ({ name: eventLabel(name), value: name }));
	},
	async getCalendars(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
		return options(await definitions.call(this, 'calendars'));
	},
	async getActivityTypes(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
		return options(await definitions.call(this, 'typAktivity'));
	},
	async getCaseStatuses(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
		return options(await definitions.call(this, 'productOfferStatus'));
	},
	/** activity results; a ✓ marks the ones that finish an event or task */
	async getActivityResults(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
		return options(await definitions.call(this, 'aktivity'), (row) => {
			let done = false;
			try {
				done = Boolean(JSON.parse(String(row.value || '{}')).done);
			} catch {
				done = false;
			}
			return `${String(row.Name ?? row.name)}${done ? ' ✓' : ''}`;
		});
	},
	/** the user's own calendar and the calendars shared with them */
	async getCalendarUsers(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
		return options((await freshflowApiRequest.call(this, 'GET', '/calendar/list')) as IDataObject[]);
	},
	async getUsers(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
		return options((await freshflowApiRequest.call(this, 'GET', '/users')) as IDataObject[]);
	},
	async getTags(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
		return options(await listTags.call(this));
	},
	/** the products an offer item may use: the caller's catalogue */
	async getProducts(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
		return options((await freshflowApiRequest.call(this, 'GET', '/offers/products')) as IDataObject[], (row) =>
			row.price !== null && row.price !== undefined ? `${String(row.name)} (${String(row.price)})` : String(row.name),
		);
	},
	async getProjectTemplates(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
		return options((await freshflowApiRequest.call(this, 'GET', '/projects/templates', { qs: { limit: 500 } })) as IDataObject[]);
	},
	async getDocumentTypes(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
		return options((await freshflowApiRequest.call(this, 'GET', '/documents/types')) as IDataObject[]);
	},
	async getDocumentMethods(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
		return options((await freshflowApiRequest.call(this, 'GET', '/documents/methods')) as IDataObject[]);
	},
};
