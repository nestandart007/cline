export interface HubActivity {
	id: number;
	timestamp: number;
	kind?: string;
	title: string;
	detail: string;
}

export interface HubStatus {
	url: string;
	clients: Array<{
		clientId: string;
		clientType: string;
		displayName?: string;
		connectedAt: number;
	}>;
	events: HubActivity[];
}
