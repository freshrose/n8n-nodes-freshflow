import type {
	IDataObject,
	IExecuteFunctions,
	INodeExecutionData,
	INodeType,
	INodeTypeDescription,
} from 'n8n-workflow';
import { NodeConnectionTypes, NodeOperationError } from 'n8n-workflow';

import { DOCUMENT_ENTITY_VALUES, properties } from './Descriptions';
import {
	date,
	filled,
	first,
	freshflowApiRequest,
	freshflowApiUpload,
	ids,
	listTags,
	loadOptions,
	num,
	withId,
} from './GenericFunctions';

/**
 * Programmatic style: the document upload reads the item's binary data and
 * sends it as multipart, and several operations need more than one request
 * (tags read-modify-write, the API key's own user as a default), which the
 * declarative routing cannot express.
 */
export class Freshflow implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'FreshFlow',
		name: 'freshflow',
		icon: { light: 'file:../../icons/freshflow.svg', dark: 'file:../../icons/freshflow.svg' },
		group: ['transform'],
		version: 1,
		subtitle: '={{$parameter["operation"] + ": " + $parameter["resource"]}}',
		description: 'Work with contacts, business cases, offers, invoices, projects, tasks, calendar events and documents in FreshFlow',
		defaults: { name: 'FreshFlow' },
		usableAsTool: true,
		inputs: [NodeConnectionTypes.Main],
		outputs: [NodeConnectionTypes.Main],
		credentials: [{ name: 'freshflowApi', required: true }],
		properties,
	};

	methods = { loadOptions };

	async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
		const items = this.getInputData();
		const returnData: INodeExecutionData[] = [];

		for (let i = 0; i < items.length; i++) {
			try {
				const resource = this.getNodeParameter('resource', i) as string;
				const operation = this.getNodeParameter('operation', i) as string;
				const result = await run.call(this, `${resource}.${operation}`, i);
				const rows = (Array.isArray(result) ? result : [result]).map((row) => withId(row ?? {}));
				returnData.push(
					...this.helpers.constructExecutionMetaData(this.helpers.returnJsonArray(rows), { itemData: { item: i } }),
				);
			} catch (error) {
				if (!this.continueOnFail()) {
					throw new NodeOperationError(this.getNode(), error as Error, { itemIndex: i });
				}
				returnData.push({ json: { error: (error as Error).message }, pairedItem: { item: i } });
			}
		}

		return [returnData];
	}
}

const ownUserId = async function (this: IExecuteFunctions): Promise<number> {
	return Number(((await freshflowApiRequest.call(this, 'GET', '/users/me')) as IDataObject).uid);
};

/** contact fields as FreshFlow takes them; tags as numbers */
const contactValues = (fields: IDataObject): IDataObject => {
	const values = filled(fields);
	if (values.tags !== undefined) values.tags = ids(values.tags);
	return filled(values);
};

const caseValues = (fields: IDataObject): IDataObject =>
	filled({
		...fields,
		clients: ids(fields.clients),
		be_users_id: num(fields.be_users_id),
		status_id: num(fields.status_id),
	});

async function contactTagIds(this: IExecuteFunctions, contactId: number): Promise<number[]> {
	const contact = (await freshflowApiRequest.call(this, 'GET', `/addressbook/contacts/${contactId}`)) as IDataObject;
	return (((contact && contact.tagsView) as IDataObject[]) ?? []).map((tag) => Number(tag.uid));
}

async function run(this: IExecuteFunctions, key: string, i: number): Promise<IDataObject | IDataObject[]> {
	const param = <T = unknown>(name: string, fallback?: T): T => this.getNodeParameter(name, i, fallback) as T;
	/** a record ID that goes into a URL path: a positive integer, nothing else */
	const idParam = (name: string): number => {
		const value = Number(this.getNodeParameter(name, i));
		if (!Number.isSafeInteger(value) || value <= 0) {
			throw new NodeOperationError(this.getNode(), `"${name}" must be a positive whole number`, { itemIndex: i });
		}
		return value;
	};
	const entityParam = (): string => {
		const value = param<string>('entity');
		if (!DOCUMENT_ENTITY_VALUES.includes(value)) {
			throw new NodeOperationError(this.getNode(), `Unknown record type "${value}"`, { itemIndex: i });
		}
		return value;
	};
	const fields = () => param<IDataObject>('fields', {});

	switch (key) {
		// ------------------------------------------------------------ contact
		case 'contact.create':
			return first(await freshflowApiRequest.call(this, 'POST', '/addressbook/contacts', { body: [contactValues(fields())] }));
		case 'contact.update':
			return first(
				await freshflowApiRequest.call(this, 'PATCH', `/addressbook/contacts/${idParam('contactId')}`, {
					body: contactValues(fields()),
				}),
			);
		case 'contact.get':
			return first(await freshflowApiRequest.call(this, 'GET', `/addressbook/contacts/${idParam('contactId')}`));
		case 'contact.find': {
			const email = param<string>('email', '').trim();
			const fulltext = param<string>('fulltext', '').trim();
			if (!email && !fulltext) {
				throw new NodeOperationError(this.getNode(), 'Fill in the email or the text to search for', { itemIndex: i });
			}
			const qs = filled({ email: email || undefined, fulltext: email ? undefined : fulltext, limit: 10 });
			return ((await freshflowApiRequest.call(this, 'GET', '/addressbook/contacts', { qs })) as IDataObject[]) ?? [];
		}
		case 'contact.addTags':
		case 'contact.removeTags': {
			// PATCH replaces the whole tag list: read it, change it, write it back
			const contactId = idParam('contactId');
			const current = await contactTagIds.call(this, contactId);
			const wanted = ids(param('tagIds', [])) ?? [];
			const tags = key === 'contact.addTags'
				? [...new Set([...current, ...wanted])]
				: current.filter((uid) => !wanted.includes(uid));
			const contact = first(await freshflowApiRequest.call(this, 'PATCH', `/addressbook/contacts/${contactId}`, { body: { tags } }));
			return { ...contact, tags };
		}

		// ------------------------------------------------------ business case
		case 'businessCase.create':
			return first(
				await freshflowApiRequest.call(this, 'POST', '/calculator/businessCases', {
					body: [caseValues({ ...fields(), name: param<string>('name') })],
				}),
			);
		case 'businessCase.update':
			return first(
				await freshflowApiRequest.call(this, 'PATCH', `/calculator/businessCases/${idParam('businessCaseId')}`, {
					body: caseValues(fields()),
				}),
			);
		case 'businessCase.get':
			return first(await freshflowApiRequest.call(this, 'GET', `/calculator/businessCases/${idParam('businessCaseId')}`));
		case 'businessCase.find':
		case 'project.find': {
			const name = param<string>('name').trim();
			const path = key === 'businessCase.find' ? '/calculator/businessCases' : '/projects';
			const rows = ((await freshflowApiRequest.call(this, 'GET', path, { qs: { fulltext: name, limit: 25 } })) as IDataObject[]) ?? [];
			const exact = param<IDataObject>('options', {}).exact !== false;
			return rows.filter((row) => !exact || String(row.name).trim().toLowerCase() === name.toLowerCase());
		}

		// -------------------------------------------------------------- offer
		case 'offer.create': {
			const extra = fields();
			const itemRows = (param<IDataObject>('items', {}).item as IDataObject[]) ?? [];
			const offerItems = itemRows
				.filter((item) => num(item.productId))
				.map((item) =>
					filled({
						productId: num(item.productId),
						amount: num(item.amount),
						price: num(item.price),
						discount: num(item.discount) || undefined,
					}),
				);
			return (await freshflowApiRequest.call(this, 'POST', '/offers', {
				body: filled({
					businessCaseId: idParam('businessCaseId'),
					name: extra.name,
					valid_until: date(extra.valid_until),
					items: offerItems,
				}),
			})) as IDataObject;
		}
		case 'offer.get':
			return (await freshflowApiRequest.call(this, 'GET', `/offers/${idParam('offerId')}`)) as IDataObject;
		case 'offer.update': {
			const extra = fields();
			const body = filled({ status: extra.status, name: extra.name, valid_until: date(extra.valid_until) });
			if (!Object.keys(body).length) {
				throw new NodeOperationError(this.getNode(), 'Add the status, name or validity to change', { itemIndex: i });
			}
			return (await freshflowApiRequest.call(this, 'PATCH', `/offers/${idParam('offerId')}`, { body })) as IDataObject;
		}
		case 'offer.send': {
			const extra = fields();
			return (await freshflowApiRequest.call(this, 'POST', `/offers/${idParam('offerId')}/send`, {
				body: filled({ to: param<string>('to'), subject: extra.subject, body: extra.body }),
				forbidden: 'This FreshFlow user may not send offers (Settings → Offers → who may send offers) or edit this offer.',
			})) as IDataObject;
		}
		case 'offer.find': {
			const filters = param<IDataObject>('filters', {});
			const qs = filled({ businessCaseId: num(filters.businessCaseId) || undefined, status: filters.status, search: filters.search, limit: 25 });
			if (Object.keys(qs).length === 1) {
				throw new NodeOperationError(this.getNode(), 'Add a filter: the business case, the status or a name to search for', { itemIndex: i });
			}
			return ((await freshflowApiRequest.call(this, 'GET', '/offers', { qs })) as IDataObject[]) ?? [];
		}

		// ------------------------------------------------------------ invoice
		case 'invoice.issue': {
			const extra = fields();
			return (await freshflowApiRequest.call(this, 'POST', '/invoices', {
				body: filled({
					businessCaseId: idParam('businessCaseId'),
					offerId: num(extra.offerId) || undefined,
					due: num(extra.due),
					note: extra.note,
					provider: extra.provider,
				}),
			})) as IDataObject;
		}
		case 'invoice.get':
			return (await freshflowApiRequest.call(this, 'GET', `/invoices/${idParam('invoiceId')}`)) as IDataObject;
		case 'invoice.getAll':
			return ((await freshflowApiRequest.call(this, 'GET', '/invoices', { qs: { businessCaseId: idParam('businessCaseId') } })) as IDataObject[]) ?? [];

		// ------------------------------------------------------------ project
		case 'project.create': {
			const extra = fields();
			return first(
				await freshflowApiRequest.call(this, 'POST', '/projects', {
					body: [
						filled({
							name: param<string>('name'),
							description: extra.description,
							start_date: date(extra.start_date),
							user_id: num(extra.user_id),
							clients: ids(extra.clients),
						}),
					],
				}),
			);
		}
		case 'project.createFromTemplate': {
			const extra = fields();
			return first(
				await freshflowApiRequest.call(this, 'POST', '/projects/fromTemplate', {
					body: filled({
						templateId: num(param('templateId')),
						name: extra.name,
						startDate: date(extra.startDate),
						clients: ids(extra.clients),
					}),
				}),
			);
		}
		case 'project.get':
			return first(await freshflowApiRequest.call(this, 'GET', `/projects/${idParam('projectId')}`));
		case 'project.update': {
			const extra = fields();
			return first(
				await freshflowApiRequest.call(this, 'PATCH', `/projects/${idParam('projectId')}`, {
					body: filled({
						name: extra.name,
						description: extra.description,
						start_date: date(extra.start_date),
						finished: date(extra.finished),
					}),
				}),
			);
		}

		// --------------------------------------------------------------- task
		case 'task.create': {
			const extra = fields();
			const userId = num(extra.user_id) ?? (await ownUserId.call(this));
			const summary = param<string>('summary');
			return first(
				await freshflowApiRequest.call(this, 'POST', '/projects/tasks', {
					body: [
						filled({
							summary,
							title: summary,
							description: extra.description,
							start: extra.start,
							user_id: userId,
							clients: ids(extra.clients),
							project_id: num(extra.project_id) || undefined,
							priority: num(extra.priority),
						}),
					],
				}),
			);
		}
		case 'task.update': {
			const extra = fields();
			return first(
				await freshflowApiRequest.call(this, 'PATCH', `/projects/tasks/${idParam('taskId')}`, {
					body: filled({
						summary: extra.summary,
						title: extra.summary,
						description: extra.description,
						start: extra.start,
						priority: num(extra.priority),
						activity_id: num(extra.activity_id),
					}),
				}),
			);
		}
		case 'task.delete':
			await freshflowApiRequest.call(this, 'DELETE', `/projects/tasks/${idParam('taskId')}`);
			return { id: idParam('taskId'), deleted: true };

		// ----------------------------------------------------- calendar event
		case 'calendarEvent.create': {
			const extra = fields();
			const userId = num(extra.user_id) ?? (await ownUserId.call(this));
			return first(
				await freshflowApiRequest.call(this, 'POST', '/calendar/events', {
					body: [
						filled({
							user_id: userId,
							title: param<string>('title'),
							start: param<string>('start'),
							end: param<string>('end'),
							cid: num(param('cid')),
							activity_type_id: num(param('activity_type_id')),
							loc: extra.loc,
							clients: ids(extra.clients),
						}),
					],
				}),
			);
		}
		case 'calendarEvent.update': {
			const extra = fields();
			return first(
				await freshflowApiRequest.call(this, 'PATCH', `/calendar/events/${idParam('eventId')}`, {
					body: filled({ title: extra.title, start: extra.start, end: extra.end, loc: extra.loc, activity_id: num(extra.activity_id) }),
				}),
			);
		}
		case 'calendarEvent.delete':
			await freshflowApiRequest.call(this, 'DELETE', `/calendar/events/${idParam('eventId')}`);
			return { id: idParam('eventId'), deleted: true };

		// ------------------------------------------------------------ comment
		case 'comment.create':
			return (await freshflowApiRequest.call(this, 'POST', '/comments', {
				body: { entity: param<string>('entity'), entityId: idParam('entityId'), message: param<string>('message') },
			})) as IDataObject;

		// ----------------------------------------------------------- document
		case 'document.upload': {
			const binaryPropertyName = param<string>('binaryPropertyName');
			const binary = this.helpers.assertBinaryData(i, binaryPropertyName);
			const buffer = await this.helpers.getBinaryDataBuffer(i, binaryPropertyName);
			const filename = (fields().filename as string) || binary.fileName || 'document';

			const form = new FormData();
			form.append('entity', entityParam());
			form.append('entityId', String(idParam('entityId')));
			form.append('document_type', String(param('document_type')));
			form.append('document_method', String(param('document_method')));
			form.append('file', new Blob([new Uint8Array(buffer)], { type: binary.mimeType || 'application/octet-stream' }), filename);

			const data = await freshflowApiUpload.call(this, '/documents/upload', form);
			return (Array.isArray(data) ? data[0] : ((data as IDataObject)?.document ?? data)) as IDataObject;
		}
		case 'document.getAll':
			return ((await freshflowApiRequest.call(this, 'GET', `/documents/${entityParam()}/${idParam('entityId')}`)) as IDataObject[]) ?? [];

		// ---------------------------------------------------------------- tag
		case 'tag.create':
			return first(await freshflowApiRequest.call(this, 'POST', '/tags', { body: [{ name: param<string>('name').trim() }] }));
		case 'tag.find': {
			const wanted = param<string>('name').trim().toLowerCase();
			return (await listTags.call(this)).filter((tag) => String(tag.name).trim().toLowerCase() === wanted);
		}
	}

	throw new NodeOperationError(this.getNode(), `The operation "${key}" is not supported`, { itemIndex: i });
}
