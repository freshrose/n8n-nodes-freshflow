import type {
	IAuthenticateGeneric,
	Icon,
	ICredentialTestRequest,
	ICredentialType,
	INodeProperties,
} from 'n8n-workflow';

/**
 * A FreshFlow API key ("ffk_…", Settings → Integrations → API keys) of the
 * user the workflow acts as. The key goes only to the FreshFlow instance given
 * here: the nodes build every URL from this address.
 */
export class FreshflowApi implements ICredentialType {
	name = 'freshflowApi';

	displayName = 'FreshFlow API';

	icon: Icon = { light: 'file:../icons/freshflow.svg', dark: 'file:../icons/freshflow.svg' };

	documentationUrl = 'https://www.freshflow.cz';

	properties: INodeProperties[] = [
		{
			displayName: 'FreshFlow Address',
			name: 'baseUrl',
			type: 'string',
			default: '',
			placeholder: 'https://app.calendee.cz',
			required: true,
			description: 'The address you sign in to FreshFlow at',
		},
		{
			displayName: 'API Key',
			name: 'apiKey',
			type: 'string',
			typeOptions: { password: true },
			default: '',
			required: true,
			description: 'Created in FreshFlow under Settings → Integrations → API keys (starts with ffk_)',
		},
	];

	authenticate: IAuthenticateGeneric = {
		type: 'generic',
		properties: {
			headers: {
				Authorization: '={{"Bearer " + $credentials.apiKey}}',
			},
		},
	};

	test: ICredentialTestRequest = {
		request: {
			baseURL: '={{$credentials.baseUrl.trim().replace(new RegExp("/+$"), "")}}',
			url: '/api/v1/users/me',
			method: 'GET',
		},
	};
}
