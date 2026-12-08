import type { INodeProperties, INodePropertyOptions } from 'n8n-workflow';

/**
 * The fields of every resource/operation. They follow FreshFlow's Zapier app
 * one to one, so both integrations send the same requests.
 */

const show = (resource: string, operation: string[]) => ({ show: { resource: [resource], operation } });

const op = (name: string, value: string, description: string, action: string): INodePropertyOptions => ({ name, value, description, action });

const operation = (resource: string, ops: INodePropertyOptions[], defaultOp: string): INodeProperties => ({
	displayName: 'Operation',
	name: 'operation',
	type: 'options',
	noDataExpression: true,
	displayOptions: { show: { resource: [resource] } },
	options: ops,
	default: defaultOp,
});

const id = (resource: string, operations: string[], name: string, displayName: string, description?: string): INodeProperties => ({
	displayName,
	name,
	type: 'number',
	required: true,
	default: 0,
	displayOptions: show(resource, operations),
	...(description ? { description } : {}),
});

const CONTACT_IDS: INodeProperties = {
	displayName: 'Contact IDs',
	name: 'clients',
	type: 'string',
	default: '',
	placeholder: '1234, 1240',
	description: 'IDs of the contacts, separated by commas',
};

const PRIORITY: INodeProperties = {
	displayName: 'Priority',
	name: 'priority',
	type: 'options',
	options: [
		{ name: 'High', value: 1 },
		{ name: 'Normal', value: 5 },
		{ name: 'Low', value: 9 },
	],
	default: 5,
};

const ACTIVITY_RESULT: INodeProperties = {
	displayName: 'Result Name or ID',
	name: 'activity_id',
	type: 'options',
	typeOptions: { loadOptionsMethod: 'getActivityResults' },
	default: '',
	description: 'E.g. done / not reached; a result marked ✓ finishes it. Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
};

const USER = (name: string, displayName: string, method = 'getUsers'): INodeProperties => ({
	displayName: `${displayName} Name or ID`,
	name,
	type: 'options',
	typeOptions: { loadOptionsMethod: method },
	default: '',
	description: 'Empty: the owner of the API key. Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
});

// ------------------------------------------------------------------ resource

export const resourceProperty: INodeProperties = {
	displayName: 'Resource',
	name: 'resource',
	type: 'options',
	noDataExpression: true,
	options: [
		{ name: 'Business Case', value: 'businessCase' },
		{ name: 'Calendar Event', value: 'calendarEvent' },
		{ name: 'Comment', value: 'comment' },
		{ name: 'Contact', value: 'contact' },
		{ name: 'Document', value: 'document' },
		{ name: 'Invoice', value: 'invoice' },
		{ name: 'Offer', value: 'offer' },
		{ name: 'Project', value: 'project' },
		{ name: 'Tag', value: 'tag' },
		{ name: 'Task', value: 'task' },
	],
	default: 'contact',
};

// ------------------------------------------------------------------ contact

const contactFields: INodeProperties[] = [
	{
		displayName: 'Kind',
		name: 'kind',
		type: 'options',
		options: [
			{ name: 'Person', value: 'individual' },
			{ name: 'Organization', value: 'organization' },
		],
		default: 'individual',
	},
	{ displayName: 'First Name', name: 'firstname', type: 'string', default: '' },
	{ displayName: 'Surname', name: 'surname', type: 'string', default: '' },
	{ displayName: 'Company', name: 'company_name', type: 'string', default: '' },
	{ displayName: 'Email', name: 'Contacts_Email_1', type: 'string', placeholder: 'name@email.com', default: '' },
	{ displayName: 'Phone', name: 'Contacts_Phone_1', type: 'string', default: '' },
	{ displayName: 'Street', name: 'address', type: 'string', default: '' },
	{ displayName: 'City', name: 'city', type: 'string', default: '' },
	{ displayName: 'ZIP', name: 'zip', type: 'string', default: '' },
	{ displayName: 'Description', name: 'description', type: 'string', typeOptions: { rows: 3 }, default: '' },
	{
		displayName: 'Tag Names or IDs',
		name: 'tags',
		type: 'multiOptions',
		typeOptions: { loadOptionsMethod: 'getTags' },
		default: [],
		description: 'On update this replaces all tags of the contact; use "Add Tags" to keep the others. Choose from the list, or specify IDs using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
	},
];

const contact: INodeProperties[] = [
	operation('contact', [
		op('Add Tags', 'addTags', 'Add tags to a contact and keep its other tags', 'Add tags to a contact'),
		op('Create', 'create', 'Create a person or an organization in the address book', 'Create a contact'),
		op('Find', 'find', 'Find contacts by exact email, or by name, phone or company', 'Find contacts'),
		op('Get', 'get', 'Get a contact', 'Get a contact'),
		op('Remove Tags', 'removeTags', 'Remove tags from a contact and keep its other tags', 'Remove tags from a contact'),
		op('Update', 'update', 'Change the filled-in fields of a contact', 'Update a contact'),
	], 'create'),
	id('contact', ['get', 'update', 'addTags', 'removeTags'], 'contactId', 'Contact ID'),
	{
		displayName: 'Fields',
		name: 'fields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: show('contact', ['create', 'update']),
		options: contactFields,
	},
	{
		displayName: 'Tag Names or IDs',
		name: 'tagIds',
		type: 'multiOptions',
		typeOptions: { loadOptionsMethod: 'getTags' },
		required: true,
		default: [],
		displayOptions: show('contact', ['addTags', 'removeTags']),
		description: 'Choose from the list, or specify IDs using an <a href="https://docs.n8n.io/code/expressions/">expression</a>',
	},
	{
		displayName: 'Email',
		name: 'email',
		type: 'string',
		placeholder: 'name@email.com',
		default: '',
		displayOptions: show('contact', ['find']),
		description: 'Exact address, upper/lower case does not matter',
	},
	{
		displayName: 'Name, Phone or Company',
		name: 'fulltext',
		type: 'string',
		default: '',
		displayOptions: show('contact', ['find']),
		description: 'Used when no email is given',
	},
];

// ------------------------------------------------------------- business case

const caseFields: INodeProperties[] = [
	{ displayName: 'Description', name: 'description', type: 'string', typeOptions: { rows: 3 }, default: '' },
	CONTACT_IDS,
	USER('be_users_id', 'Owner'),
	{
		displayName: 'Status Name or ID',
		name: 'status_id',
		type: 'options',
		typeOptions: { loadOptionsMethod: 'getCaseStatuses' },
		default: '',
		description: 'A won or lost status fires the "Business case won/lost" trigger. Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
	},
];

const businessCase: INodeProperties[] = [
	operation('businessCase', [
		op('Create', 'create', 'Create a business case (deal)', 'Create a business case'),
		op('Find', 'find', 'Find business cases by name', 'Find business cases'),
		op('Get', 'get', 'Get a business case', 'Get a business case'),
		op('Update', 'update', 'Change the filled-in fields of a business case, e.g. its status', 'Update a business case'),
	], 'create'),
	id('businessCase', ['get', 'update'], 'businessCaseId', 'Business Case ID'),
	{
		displayName: 'Name',
		name: 'name',
		type: 'string',
		required: true,
		default: '',
		displayOptions: show('businessCase', ['create', 'find']),
	},
	{
		displayName: 'Options',
		name: 'options',
		type: 'collection',
		placeholder: 'Add Option',
		default: {},
		displayOptions: show('businessCase', ['find']),
		options: [
			{
				displayName: 'Exact Name Only',
				name: 'exact',
				type: 'boolean',
				default: true,
				description: 'Whether to return only cases with exactly this name (otherwise any name containing the text). Without this option only exact names are returned.',
			},
		],
	},
	{
		displayName: 'Additional Fields',
		name: 'fields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: show('businessCase', ['create']),
		options: caseFields,
	},
	{
		displayName: 'Update Fields',
		name: 'fields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: show('businessCase', ['update']),
		options: [{ displayName: 'Name', name: 'name', type: 'string', default: '' }, ...caseFields],
	},
];

// --------------------------------------------------------------------- offer

const OFFER_STATUSES = [
	{ name: 'Created', value: 'created' },
	{ name: 'Sent', value: 'sent' },
	{ name: 'Approved', value: 'approved' },
	{ name: 'Rejected', value: 'rejected' },
];

const offer: INodeProperties[] = [
	operation('offer', [
		op('Create', 'create', 'Create an offer on a business case, from its products or from the items given', 'Create an offer'),
		op('Find', 'find', 'Find offers of a business case, by status or by name', 'Find offers'),
		op('Get', 'get', 'Get an offer with its items', 'Get an offer'),
		op('Send', 'send', 'Email the offer as a PDF from your mailbox connected in FreshFlow', 'Send an offer'),
		op('Update', 'update', 'Change the status (sent, approved, rejected), name or validity of an offer', 'Update an offer'),
	], 'create'),
	id('offer', ['create'], 'businessCaseId', 'Business Case ID'),
	id('offer', ['get', 'update', 'send'], 'offerId', 'Offer ID'),
	{
		displayName: 'Additional Fields',
		name: 'fields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: show('offer', ['create']),
		options: [
			{ displayName: 'Name', name: 'name', type: 'string', default: '', description: 'Empty: "Nabídka - &lt;case name&gt;"' },
			{ displayName: 'Valid Until', name: 'valid_until', type: 'dateTime', default: '' },
		],
	},
	{
		displayName: 'Items',
		name: 'items',
		type: 'fixedCollection',
		typeOptions: { multipleValues: true },
		placeholder: 'Add Item',
		default: {},
		displayOptions: show('offer', ['create']),
		description: 'No items: the offer takes the products of the business case',
		options: [
			{
				displayName: 'Item',
				name: 'item',
				values: [
					{
						displayName: 'Product Name or ID',
						name: 'productId',
						type: 'options',
						typeOptions: { loadOptionsMethod: 'getProducts' },
						default: '',
						description: 'Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>',
					},
					{ displayName: 'Amount', name: 'amount', type: 'number', default: 1 },
					{
						displayName: 'Unit Price Without VAT',
						name: 'price',
						type: 'string',
						default: '',
						description: 'Empty: the standard price of the product',
					},
					{ displayName: 'Discount %', name: 'discount', type: 'number', default: 0 },
				],
			},
		],
	},
	{
		displayName: 'Update Fields',
		name: 'fields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: show('offer', ['update']),
		options: [
			{
				displayName: 'Status',
				name: 'status',
				type: 'options',
				options: OFFER_STATUSES,
				default: 'sent',
				description: 'Sent / approved / rejected fires the matching FreshFlow trigger',
			},
			{ displayName: 'Name', name: 'name', type: 'string', default: '' },
			{ displayName: 'Valid Until', name: 'valid_until', type: 'dateTime', default: '' },
		],
	},
	{
		displayName: 'To (Email)',
		name: 'to',
		type: 'string',
		placeholder: 'name@email.com',
		required: true,
		default: '',
		displayOptions: show('offer', ['send']),
	},
	{
		displayName: 'Additional Fields',
		name: 'fields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: show('offer', ['send']),
		options: [
			{ displayName: 'Subject', name: 'subject', type: 'string', default: '', description: 'Empty: your offer email template' },
			{ displayName: 'Message', name: 'body', type: 'string', typeOptions: { rows: 5 }, default: '', description: 'Empty: your offer email template' },
		],
	},
	{
		displayName: 'Filters',
		name: 'filters',
		type: 'collection',
		placeholder: 'Add Filter',
		default: {},
		displayOptions: show('offer', ['find']),
		options: [
			{ displayName: 'Business Case ID', name: 'businessCaseId', type: 'number', default: 0 },
			{ displayName: 'Status', name: 'status', type: 'options', options: OFFER_STATUSES, default: 'created' },
			{ displayName: 'Offer, Case or Client Name', name: 'search', type: 'string', default: '' },
		],
	},
];

// ------------------------------------------------------------------- invoice

const invoice: INodeProperties[] = [
	operation('invoice', [
		op('Get', 'get', 'Get an invoice', 'Get an invoice'),
		op('Get Many', 'getAll', 'Get the invoices of a business case', 'Get invoices of a business case'),
		op('Issue', 'issue', 'Issue an invoice for a won business case in the connected accounting system (Fakturoid, iDoklad, …)', 'Issue an invoice'),
	], 'issue'),
	id('invoice', ['issue', 'getAll'], 'businessCaseId', 'Business Case ID', 'For "Issue": the case must be won and have a customer. This creates a tax document.'),
	id('invoice', ['get'], 'invoiceId', 'Invoice ID'),
	{
		displayName: 'Additional Fields',
		name: 'fields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: show('invoice', ['issue']),
		options: [
			{ displayName: 'From Offer (ID)', name: 'offerId', type: 'number', default: 0, description: 'Empty: the products of the business case' },
			{ displayName: 'Due in (Days)', name: 'due', type: 'number', default: 14 },
			{ displayName: 'Note', name: 'note', type: 'string', typeOptions: { rows: 3 }, default: '' },
			{
				displayName: 'Accounting System',
				name: 'provider',
				type: 'string',
				default: '',
				placeholder: 'fakturoid',
				description: 'Only when several are connected, e.g. fakturoid or idoklad',
			},
		],
	},
];

// ------------------------------------------------------------------- project

const project: INodeProperties[] = [
	operation('project', [
		op('Create', 'create', 'Create an empty project', 'Create a project'),
		op('Create From Template', 'createFromTemplate', 'Create a project with the tasks of a project template', 'Create a project from a template'),
		op('Find', 'find', 'Find projects by name', 'Find projects'),
		op('Get', 'get', 'Get a project', 'Get a project'),
		op('Update', 'update', 'Change a project: name, description, start, or mark it finished', 'Update a project'),
	], 'create'),
	id('project', ['get', 'update'], 'projectId', 'Project ID'),
	{
		displayName: 'Name',
		name: 'name',
		type: 'string',
		required: true,
		default: '',
		displayOptions: show('project', ['create', 'find']),
	},
	{
		displayName: 'Options',
		name: 'options',
		type: 'collection',
		placeholder: 'Add Option',
		default: {},
		displayOptions: show('project', ['find']),
		options: [
			{
				displayName: 'Exact Name Only',
				name: 'exact',
				type: 'boolean',
				default: true,
				description: 'Whether to return only projects with exactly this name (otherwise any name containing the text). Without this option only exact names are returned.',
			},
		],
	},
	{
		displayName: 'Template Name or ID',
		name: 'templateId',
		type: 'options',
		typeOptions: { loadOptionsMethod: 'getProjectTemplates' },
		required: true,
		default: '',
		displayOptions: show('project', ['createFromTemplate']),
		description: 'Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>',
	},
	{
		displayName: 'Additional Fields',
		name: 'fields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: show('project', ['create']),
		options: [
			{ displayName: 'Description', name: 'description', type: 'string', typeOptions: { rows: 3 }, default: '' },
			{ displayName: 'Start', name: 'start_date', type: 'dateTime', default: '' },
			USER('user_id', 'Owner'),
			CONTACT_IDS,
		],
	},
	{
		displayName: 'Additional Fields',
		name: 'fields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: show('project', ['createFromTemplate']),
		options: [
			{ displayName: 'Name', name: 'name', type: 'string', default: '' },
			{ displayName: 'Start', name: 'startDate', type: 'dateTime', default: '', description: 'The task dates of the template count from here' },
			CONTACT_IDS,
		],
	},
	{
		displayName: 'Update Fields',
		name: 'fields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: show('project', ['update']),
		options: [
			{ displayName: 'Name', name: 'name', type: 'string', default: '' },
			{ displayName: 'Description', name: 'description', type: 'string', typeOptions: { rows: 3 }, default: '' },
			{ displayName: 'Start', name: 'start_date', type: 'dateTime', default: '' },
			{ displayName: 'Finished On', name: 'finished', type: 'dateTime', default: '', description: 'A date marks the project finished' },
		],
	},
];

// ---------------------------------------------------------------------- task

const task: INodeProperties[] = [
	operation('task', [
		op('Create', 'create', 'Create a task (to-do) for a user', 'Create a task'),
		op('Delete', 'delete', 'Delete a task', 'Delete a task'),
		op('Update', 'update', 'Change a task, or finish it with a result', 'Update a task'),
	], 'create'),
	id('task', ['update', 'delete'], 'taskId', 'Task ID'),
	{
		displayName: 'Title',
		name: 'summary',
		type: 'string',
		required: true,
		default: '',
		displayOptions: show('task', ['create']),
	},
	{
		displayName: 'Additional Fields',
		name: 'fields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: show('task', ['create']),
		options: [
			{ displayName: 'Description', name: 'description', type: 'string', typeOptions: { rows: 3 }, default: '' },
			{ displayName: 'Due', name: 'start', type: 'dateTime', default: '' },
			USER('user_id', 'Assigned To'),
			CONTACT_IDS,
			{ displayName: 'Project ID', name: 'project_id', type: 'number', default: 0 },
			PRIORITY,
		],
	},
	{
		displayName: 'Update Fields',
		name: 'fields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: show('task', ['update']),
		options: [
			{ displayName: 'Title', name: 'summary', type: 'string', default: '' },
			{ displayName: 'Description', name: 'description', type: 'string', typeOptions: { rows: 3 }, default: '' },
			{ displayName: 'Due', name: 'start', type: 'dateTime', default: '' },
			PRIORITY,
			ACTIVITY_RESULT,
		],
	},
];

// ------------------------------------------------------------ calendar event

const calendarEvent: INodeProperties[] = [
	operation('calendarEvent', [
		op('Create', 'create', 'Create an activity (meeting, call, …) in a calendar', 'Create a calendar event'),
		op('Delete', 'delete', 'Delete a calendar event', 'Delete a calendar event'),
		op('Update', 'update', 'Change a calendar event: title, time, place, or its result', 'Update a calendar event'),
	], 'create'),
	id('calendarEvent', ['update', 'delete'], 'eventId', 'Event ID'),
	{ displayName: 'Title', name: 'title', type: 'string', required: true, default: '', displayOptions: show('calendarEvent', ['create']) },
	{ displayName: 'Start', name: 'start', type: 'dateTime', required: true, default: '', displayOptions: show('calendarEvent', ['create']) },
	{ displayName: 'End', name: 'end', type: 'dateTime', required: true, default: '', displayOptions: show('calendarEvent', ['create']) },
	{
		displayName: 'Calendar Name or ID',
		name: 'cid',
		type: 'options',
		typeOptions: { loadOptionsMethod: 'getCalendars' },
		required: true,
		default: '',
		displayOptions: show('calendarEvent', ['create']),
		description: 'Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>',
	},
	{
		displayName: 'Activity Type Name or ID',
		name: 'activity_type_id',
		type: 'options',
		typeOptions: { loadOptionsMethod: 'getActivityTypes' },
		required: true,
		default: '',
		displayOptions: show('calendarEvent', ['create']),
		description: 'Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>',
	},
	{
		displayName: 'Additional Fields',
		name: 'fields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: show('calendarEvent', ['create']),
		options: [
			USER('user_id', 'In the Calendar Of', 'getCalendarUsers'),
			{ displayName: 'Location', name: 'loc', type: 'string', default: '' },
			CONTACT_IDS,
		],
	},
	{
		displayName: 'Update Fields',
		name: 'fields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: show('calendarEvent', ['update']),
		options: [
			{ displayName: 'Title', name: 'title', type: 'string', default: '' },
			{ displayName: 'Start', name: 'start', type: 'dateTime', default: '' },
			{ displayName: 'End', name: 'end', type: 'dateTime', default: '' },
			{ displayName: 'Location', name: 'loc', type: 'string', default: '' },
			ACTIVITY_RESULT,
		],
	},
];

// ------------------------------------------------------------------- comment

const comment: INodeProperties[] = [
	operation('comment', [op('Create', 'create', 'Add a comment to the discussion of a business case, task or project', 'Create a comment')], 'create'),
	{
		displayName: 'On',
		name: 'entity',
		type: 'options',
		options: [
			{ name: 'Business Case', value: 'businessCase' },
			{ name: 'Task', value: 'task' },
			{ name: 'Project', value: 'project' },
		],
		default: 'businessCase',
		displayOptions: show('comment', ['create']),
	},
	id('comment', ['create'], 'entityId', 'Record ID', 'ID of the business case, task or project'),
	{
		displayName: 'Comment',
		name: 'message',
		type: 'string',
		typeOptions: { rows: 4 },
		required: true,
		default: '',
		displayOptions: show('comment', ['create']),
	},
];

// ------------------------------------------------------------------ document

const DOCUMENT_ENTITIES = [
	{ name: 'Contact', value: 'AddressRecord' },
	{ name: 'Business Case', value: 'BusinessCaseRecord' },
	{ name: 'Project', value: 'ProjectRecord' },
	{ name: 'Calendar Event', value: 'EventRecord' },
	{ name: 'Task', value: 'ProjectTaskRecord' },
];

export const DOCUMENT_ENTITY_VALUES = DOCUMENT_ENTITIES.map((entity) => entity.value);

const document: INodeProperties[] = [
	operation('document', [
		op('Get Many', 'getAll', 'List the documents of a record', 'Get documents of a record'),
		op('Upload', 'upload', 'Upload a file to a contact, business case, project, calendar event or task', 'Upload a document'),
	], 'upload'),
	{
		displayName: 'Input Binary Field',
		name: 'binaryPropertyName',
		type: 'string',
		required: true,
		default: 'data',
		displayOptions: show('document', ['upload']),
		hint: 'The name of the input binary field containing the file to upload',
	},
	{
		displayName: 'Record Type',
		name: 'entity',
		type: 'options',
		options: DOCUMENT_ENTITIES,
		default: 'AddressRecord',
		displayOptions: show('document', ['upload', 'getAll']),
	},
	id('document', ['upload', 'getAll'], 'entityId', 'Record ID'),
	{
		displayName: 'Document Type Name or ID',
		name: 'document_type',
		type: 'options',
		typeOptions: { loadOptionsMethod: 'getDocumentTypes' },
		required: true,
		default: '',
		displayOptions: show('document', ['upload']),
		description: 'Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>',
	},
	{
		displayName: 'How It Was Obtained Name or ID',
		name: 'document_method',
		type: 'options',
		typeOptions: { loadOptionsMethod: 'getDocumentMethods' },
		required: true,
		default: '',
		displayOptions: show('document', ['upload']),
		description: 'Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>',
	},
	{
		displayName: 'Additional Fields',
		name: 'fields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: show('document', ['upload']),
		options: [{ displayName: 'File Name', name: 'filename', type: 'string', default: '', description: 'Empty: the name the file came with' }],
	},
];

// ----------------------------------------------------------------------- tag

const tag: INodeProperties[] = [
	operation('tag', [
		op('Create', 'create', 'Create a tag', 'Create a tag'),
		op('Find', 'find', 'Find a tag by its exact name', 'Find a tag'),
	], 'find'),
	{ displayName: 'Name', name: 'name', type: 'string', required: true, default: '', displayOptions: show('tag', ['create', 'find']) },
];

export const properties: INodeProperties[] = [
	resourceProperty,
	...contact,
	...businessCase,
	...offer,
	...invoice,
	...project,
	...task,
	...calendarEvent,
	...comment,
	...document,
	...tag,
];
