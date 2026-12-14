export interface AuthOptions {
	email: string;
	password: string;
}

export interface RegisterOptions extends AuthOptions {
	name: string;
}

export interface AuthResponse {
	success: boolean;
	message?: string;
}

export interface PublicUser {
	id: string;
	email: string;
	name: string | null;
	mizuInternalId?: string | null;
}

export type AuthenticationState = {
	isAuthenticated: boolean;
	user: PublicUser | null;
};
